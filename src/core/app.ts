// Wires core together behind the seams it is given; the composition root calls it.
import { createCommands, type Commands } from "./commands.ts";
import type { CharsetDetector } from "./charset-detector.ts";
import type { FileAccess, PickedFile } from "./file-access.ts";
import type { Fullscreen } from "./fullscreen.ts";
import type { Logger } from "./logger.ts";
import { createNotices, type Notice } from "./notices.ts";
import { read, type Observable } from "./observable.ts";
import type { PlayerEngine } from "./player-engine.ts";
import { createPlayer, type Player } from "./player.ts";
import { createReporter } from "./reporter.ts";
import { setVolume, stepVolume, toggleMute } from "./sound.ts";
import type { TrackNumber } from "./subtitles/track-number.ts";
import type { TextDecoding } from "./text-decoding.ts";

/** What core needs from outside. */
export interface AppDependencies {
  readonly fileAccess: FileAccess;
  /** Picks the engine for a file (ARCH-11). Every call gives a new engine. */
  createEngine(file: PickedFile): PlayerEngine;
  /** Reads the bytes of subtitle files as text (ARCH-15). */
  readonly textDecoding: TextDecoding;
  /** Guesses the encoding of a subtitle file (ARCH-15). */
  readonly charsetDetector: CharsetDetector;
  readonly fullscreen: Fullscreen;
  readonly logger: Logger;
  /** Loads the app anew, which drops all of its state. */
  reloadPage(): void;
}

/** Everything the UI reads and does goes through this (ARCH-7). */
export interface App {
  readonly commands: Commands;
  readonly player: Player;
  /** What the UI may read of it: entering and leaving go through commands. */
  readonly fullscreen: Pick<Fullscreen, "available" | "active">;
  readonly notices: {
    readonly visible: Observable<readonly Notice[]>;
    /** Removes the Notice the user closed; an unknown id changes nothing. */
    close(id: number): void;
  };
  /** For the global handlers of failures that no command caused (ERR-14). */
  reportUnexpectedError(cause: unknown): void;
}

/** An app with no video open. */
export function createApp(dependencies: AppDependencies): App {
  const { fileAccess, textDecoding, charsetDetector, fullscreen, logger } =
    dependencies;
  const notices = createNotices();
  const reporter = createReporter({ logger, notices });
  const { player, open, current, changeSound } = createPlayer({
    createEngine: (file) => dependencies.createEngine(file),
    subtitleDecoding: { textDecoding, charsetDetector },
    reporter,
    notices,
  });

  /** Reports a failure without a typed code (ERR-14). */
  const reportUnexpectedError = (cause: unknown) =>
    reporter.report({ code: "app.unexpected-error", params: {} }, cause);

  let dialogOpen = false;
  /**
   * Shows the file dialog of `show` and hands what the user ends it with to
   * `use`; does neither while a dialog is open already, since a browser shows one
   * at a time. `use` gets the choice as soon as the dialog ends: an opening that
   * a newer pick is to cancel must not get any further first.
   */
  const inOneDialog = async <T>(
    show: () => Promise<T>,
    use: (chosen: T) => void | Promise<void>,
  ) => {
    if (dialogOpen) return;
    dialogOpen = true;
    let chosen: T;
    try {
      chosen = await show();
    } finally {
      dialogOpen = false;
    }
    await use(chosen);
  };
  /** Lets the user pick files and opens the video among them. */
  const openFile = () => inOneDialog(() => fileAccess.pick(), open);
  /** The place of this track in the session open now; none without a session. */
  const placeOf = (track: TrackNumber) => current()?.trackPlaces[track];

  const commands = createCommands(
    {
      "play.toggle": () => current()?.toggle(),
      "play.stop": () => current()?.stop(),
      "play.seek-to": ({ ms }) => current()?.seekTo(ms),
      "play.seek-step": ({ ms }) => current()?.seekStep(ms),
      "play.set-speed": ({ speed }) => current()?.setSpeed(speed),
      "play.speed-step": ({ steps }) => current()?.stepSpeed(steps),
      "play.set-volume": ({ volume }) => changeSound(() => setVolume(volume)),
      "play.volume-step": ({ delta }) =>
        changeSound((sound) => stepVolume(sound, delta)),
      "play.toggle-mute": () => changeSound(toggleMute),
      "play.retry": () => current()?.retry(),
      // No await before `enter`: a browser allows it only during a user gesture.
      "play.toggle-fullscreen": () => {
        if (!fullscreen.available) return;
        return read(fullscreen.active)
          ? fullscreen.leave()
          : fullscreen.enter();
      },
      // Closing what lies over the video will come before this (PLAY-16).
      "app.escape": () =>
        read(fullscreen.active) ? fullscreen.leave() : undefined,
      "app.open-file": openFile,
      "app.reload": () => dependencies.reloadPage(),
      "sub.pick-file": ({ track }) => {
        // The place of the session open now: once that one is replaced, its
        // places load nothing.
        const place = placeOf(track);
        if (!place) return;
        return inOneDialog(
          () => fileAccess.pickOne(),
          (file) => (file ? place.load(file) : undefined),
        );
      },
      "sub.unload": ({ track }) => placeOf(track)?.unload(),
      "sub.toggle-visible": ({ track }) => placeOf(track)?.toggleVisible(),
      "sub.set-font-size": ({ track, percent }) =>
        placeOf(track)?.setFontSize(percent),
      "sub.set-encoding": ({ track, encoding }) =>
        placeOf(track)?.setEncoding(encoding),
      "sub.open-encoding": ({ track }) => placeOf(track)?.openEncoding(),
      "sub.set-frame-rate": ({ track, side, fps }) =>
        placeOf(track)?.setFrameRate(side, fps),
      "sub.offset-step": ({ track, ms }) => placeOf(track)?.stepOffset(ms),
      "sub.offset-reset": ({ track }) => placeOf(track)?.resetOffset(),
      "cue.previous": () => current()?.moveToCue("previous"),
      "cue.next": () => current()?.moveToCue("next"),
      "cue.start-of-current": () => current()?.moveToCue("start-of-current"),
    },
    {
      started: () => {
        // An unexpected error has no operation of its own, so any command that
        // completes ends its series (ERR-21).
        const attempt = reporter.attempt("app.unexpected-error");
        return {
          completed: () => attempt.succeeded(),
          failed: reportUnexpectedError,
        };
      },
    },
  );

  return {
    commands,
    player,
    fullscreen: {
      available: fullscreen.available,
      active: fullscreen.active,
    },
    notices,
    reportUnexpectedError,
  };
}
