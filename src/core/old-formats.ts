// What the app does about videos in old formats, whose decoder the user
// downloads on request (ADR 0005).
import type { AppSettingsController } from "./app-settings.ts";
import { isSilent, type AudioTrack } from "./audio/audio-track.ts";
import type { CommandHandlers } from "./commands.ts";
import {
  DecoderDownloadError,
  type ConversionDecoder,
  type DecoderState,
} from "./conversion-decoder.ts";
import type { PickedFile } from "./file-access.ts";
import { createValue, onChange, read, type Observable } from "./observable.ts";
import type { Reporter } from "./reporter.ts";
import type { PlaybackSessionController } from "./session.ts";

/** What the player tells about the videos it opens. */
export interface OldFormatsPlayerEvents {
  /** The user has picked files; what was wanted before counts no more. */
  picked(): void;
  /** This pick was refused, as its video needs the decoder. */
  refused(files: readonly PickedFile[]): void;
  /** `session` has just become the open one, with these Audio tracks. */
  opened(
    session: PlaybackSessionController,
    audioTracks: readonly AudioTrack[],
  ): void;
}

/** What of the player the decoder has a say in. */
export interface OldFormatsPlayer {
  /** As `PlayerController.open` says. */
  open(files: readonly PickedFile[]): Promise<void>;
  /** As `PlayerController.decoderArrived` says. */
  decoderArrived(): void;
}

/** What the UI can follow about the decoder. */
export interface OldFormatsView {
  /** How the device stands with the decoder. */
  readonly state: Observable<DecoderState>;
  /**
   * Whether to ask the user, in the empty video area, to download the decoder or to
   * decline it: it is absent and the question was never answered.
   */
  readonly offered: Observable<boolean>;
}

/** The decoder as the app deals with it. */
export interface OldFormats extends OldFormatsPlayerEvents {
  readonly view: OldFormatsView;
  /** What carries out the commands about the decoder. */
  readonly commands: Pick<
    CommandHandlers,
    | "app.download-decoder"
    | "app.download-decoder-and-open"
    | "app.remove-decoder"
    | "app.decline-decoder"
  >;
}

/** Whether the decoder is not there, and a download can bring it. */
const isLacking = (state: DecoderState): boolean =>
  state === "absent" || state === "downloading";

/** Deals with `decoder` and what of the player it has a say in. */
export function createOldFormats({
  decoder,
  settings,
  player,
  reporter,
  onFailure,
}: {
  decoder: ConversionDecoder;
  settings: Pick<
    AppSettingsController,
    "decoderQuestionOpen" | "answerDecoderQuestion"
  >;
  reporter: Reporter;
  player: OldFormatsPlayer;
  /** Takes a bug in what follows the arrival of the decoder, which no command awaits. */
  onFailure: (cause: unknown) => void;
}): OldFormats {
  /** The pick refused last for needing the decoder; null before there is one. */
  let refused: readonly PickedFile[] | null = null;
  /** Whether the user wants it opened once the decoder is there. */
  let wanted = false;
  /**
   * Whether the decoder was lacking at some time since the last pick, whose engine
   * may so have done without it, although it is there by now.
   */
  let lacked = false;

  const offered = createValue(false);
  /** Brings `offered` up to date. Never ended, as the app lives as long. */
  const offer = () =>
    offered.set(
      read(settings.decoderQuestionOpen) && read(decoder.state) === "absent",
    );
  settings.decoderQuestionOpen.subscribe(offer);
  decoder.state.subscribe(offer);

  /**
   * Downloads the decoder, which answers the question of the first start; a
   * download that fails is told, and no more. Does nothing where there is nothing
   * to download: on a device that cannot convert, or before it has been looked at.
   */
  const download = async () => {
    const state = read(decoder.state);
    if (state === "checking" || state === "unavailable") return;
    settings.answerDecoderQuestion();
    try {
      await decoder.download();
    } catch (cause) {
      if (!(cause instanceof DecoderDownloadError)) throw cause;
      reporter.report(
        { code: "app.decoder-not-downloaded", params: {} },
        cause,
      );
    }
  };

  /** Opens the pick that the user wants, once. */
  const openWanted = async () => {
    if (!wanted || !refused) return;
    const files = refused;
    wanted = false;
    refused = null;
    await player.open(files);
  };

  /** The open session that plays without its sound for want of the decoder. */
  let soundless: PlaybackSessionController | null = null;

  /** Does what waited for the decoder, which has just become present. */
  const arrived = async () => {
    reporter.closeNotices("app.decoder-not-downloaded");
    reporter.closeNotices("open.needs-decoder");
    reporter.closeNotices("play.sound-needs-decoder");
    player.decoderArrived();
    const session = soundless;
    soundless = null;
    // Both at once: the session stays when the wanted pick does not open.
    await Promise.all([session?.reopen(), openWanted()]);
  };
  onChange(decoder.state, (state) => {
    lacked ||= isLacking(state);
    if (state === "present") void arrived().catch(onFailure);
  });

  return {
    view: { state: decoder.state, offered },
    picked() {
      wanted = false;
      lacked = isLacking(read(decoder.state));
    },
    refused(files) {
      refused = files;
    },
    opened(session, audioTracks) {
      // About the session that has just gone (ERR-6).
      reporter.closeNotices("play.sound-needs-decoder");
      soundless = null;
      if (!isSilent(audioTracks)) return;
      if (isLacking(read(decoder.state))) {
        soundless = session;
        reporter.report({
          code: "play.sound-needs-decoder",
          params: { file: session.session.fileName },
        });
      } else if (lacked) {
        // It has arrived during this opening, so no change will tell of it again
        // (PLAY-30). Once: a reopened session does not come here.
        void session.reopen().catch(onFailure);
      }
    },
    commands: {
      "app.decline-decoder": () => settings.answerDecoderQuestion(),
      "app.download-decoder": download,
      "app.remove-decoder": async () => {
        if (read(decoder.state) === "present") await decoder.remove();
      },
      async "app.download-decoder-and-open"() {
        wanted = true;
        await download();
        // Present already before the command, so no change has told of it. The
        // wish of a download that failed stays, for a later one.
        if (read(decoder.state) === "present") await openWanted();
      },
    },
  };
}
