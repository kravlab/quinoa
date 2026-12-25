import type { Report } from "../codes.ts";
import type { PickedFile } from "../file-access.ts";
import { createNotices } from "../notices.ts";
import { createValue, read } from "../observable.ts";
import {
  createPlayer,
  type PlaybackSession,
  type PlayerController,
} from "../player.ts";
import type { VideoState } from "../records.ts";
import { createReporter } from "../reporter.ts";
import { DEFAULT_SOUND } from "../sound.ts";
import { DEFAULT_FONT_SIZE_PERCENT } from "../subtitles/font-size.ts";
import { DEFAULT_FRAME_RATES } from "../subtitles/frame-rate.ts";
import type { SubtitleTrack } from "../subtitles/subtitle-track.ts";
import type { TrackNumber } from "../subtitles/track-number.ts";
import type { TrackPlaceControls } from "../subtitles/track-place.ts";
import type { TrackState } from "../subtitles/track-state.ts";
import { FakeCharsetDetector } from "./fake-charset-detector.ts";
import { FakePlayerEngine } from "./fake-player-engine.ts";
import { FakeTextDecoding } from "./fake-text-decoding.ts";
import { RecordingLogger } from "./recording-logger.ts";
import { srtBytes } from "./srt-file.ts";
import { namedFile } from "./video-file.ts";

/** The texts of the Cues of a track that are active now. */
export const activeTexts = (track: SubtitleTrack): string[] =>
  read(track.activeCues).map(({ runs }) =>
    runs.map(({ text }) => text).join(""),
  );

/** The track of this number in `session`; null while there is none. */
export const trackOrNullOf = (
  session: PlaybackSession | null,
  number: TrackNumber,
): SubtitleTrack | null => session && read(session.tracks[number]);

/** The track of this number, which the test expects to be loaded. */
export function trackOf(
  session: PlaybackSession | null,
  number: TrackNumber,
): SubtitleTrack {
  const track = trackOrNullOf(session, number);
  if (!track) throw new Error(`Track ${number} is not loaded.`);
  return track;
}

/**
 * What a Video state holds of a track of `srtFile`: nothing was changed about
 * it, except what `fields` says.
 */
export const rememberedTrack = (
  fields: Partial<TrackState> = {},
): TrackState => ({
  fileName: "kept.srt",
  bytes: srtBytes(),
  format: "srt",
  frameRates: DEFAULT_FRAME_RATES,
  offsetMs: 0,
  fontSizePercent: DEFAULT_FONT_SIZE_PERCENT,
  encoding: null,
  visible: true,
  ...fields,
});

/** The player on fakes, with the Subtitle tracks of its Playback session. */
export class TracksHarness {
  /** Has no idea unless a test gives it labels. */
  readonly charsetDetector = new FakeCharsetDetector();
  readonly logger = new RecordingLogger();
  /** What is remembered of the tracks of every video opened from now on. */
  remembered: VideoState["tracks"] | null = null;
  /** What the sessions have told about their tracks, the oldest first. */
  readonly told: VideoState["tracks"][] = [];
  /** The font sizes chosen by the user, as the App settings take them. */
  readonly chosenFontSizes: number[] = [];
  readonly #notices = createNotices();
  readonly #player: PlayerController;
  #engine: FakePlayerEngine | null = null;

  /** Wires the player to the fakes; no video is open. */
  constructor() {
    this.#player = createPlayer({
      createEngine: () => (this.#engine = new FakePlayerEngine()),
      sound: createValue(DEFAULT_SOUND),
      subtitleDecoding: {
        textDecoding: new FakeTextDecoding(),
        charsetDetector: this.charsetDetector,
      },
      // Starts no place with another size: what lasts longer than a session is
      // the app's matter.
      fontSizes: {
        initial: () => DEFAULT_FONT_SIZE_PERCENT,
        chosen: (_, percent) => void this.chosenFontSizes.push(percent),
      },
      translationSourceTypes: [],
      videoStates: {
        find: () =>
          Promise.resolve({
            start: () =>
              this.remembered && {
                speed: 1,
                positionMs: 0,
                tracks: this.remembered,
              },
            failure: null,
            createSaver: ({ state }) => ({
              save: async () => void this.told.push(state().tracks),
              // The last write is no change of a track.
              close() {},
            }),
          }),
      },
      reporter: createReporter({ logger: this.logger, notices: this.#notices }),
      notices: this.#notices,
    });
  }

  /** The visible Notices without their ids, newest first. */
  get notices(): Report[] {
    return read(this.#notices.visible).map(
      ({ code, params }) => ({ code, params }) as Report,
    );
  }

  /** The open Playback session, which the test expects to be there. */
  get session(): PlaybackSession {
    const session = read(this.#player.player.playbackSession);
    if (!session) throw new Error("No Playback session is open.");
    return session;
  }

  /** What can be done with one track of the open Playback session. */
  place(number: TrackNumber): TrackPlaceControls {
    const controls = this.#player.current();
    if (!controls) throw new Error("No Playback session is open.");
    return controls.trackPlaces[number];
  }

  /** The loaded track of this number; null while there is none. */
  trackOrNull(number: TrackNumber): SubtitleTrack | null {
    return trackOrNullOf(this.session, number);
  }

  /** The track of this number, which the test expects to be loaded. */
  track(number: TrackNumber): SubtitleTrack {
    return trackOf(this.session, number);
  }

  /** Opens a new video, which replaces the open one, with these other files. */
  async open(video = "film.mp4", ...files: PickedFile[]): Promise<void> {
    await this.#player.open([namedFile(video), ...files]);
  }

  /** Moves the video, which stays paused. */
  seekTo(ms: number): void {
    if (!this.#engine) throw new Error("No video has been opened.");
    this.#engine.seekTo(ms);
  }
}

/** The player with a video open that has no Subtitle track. */
export async function withSession(): Promise<TracksHarness> {
  const harness = new TracksHarness();
  await harness.open();
  return harness;
}

/** The player with a video open that has these remembered tracks. */
export async function withRemembered(
  one: TrackState | null,
  two: TrackState | null = null,
): Promise<TracksHarness> {
  const harness = new TracksHarness();
  harness.remembered = { 1: one, 2: two };
  await harness.open();
  return harness;
}
