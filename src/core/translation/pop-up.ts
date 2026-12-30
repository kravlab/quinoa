// The Translation pop-up of a Playback session: the Word it is open for, and when
// it closes and plays the video on (POP-7, POP-8, POP-23).
import { UNEXPECTED_ERROR } from "../codes.ts";
import { createValue, onChange, read, type Observable } from "../observable.ts";
import type { Playback } from "../player-engine.ts";
import type { Reporter } from "../reporter.ts";
import type { SessionTracks } from "../subtitles/session-tracks.ts";
import type { ClickedWord } from "../subtitles/words.ts";
import { openTabs, type OpenTabs, type PopUpTab } from "./pop-up-tabs.ts";
import type { TranslationSourceType } from "./translation-source.ts";

/**
 * How far the time of a paused video may be from where it stood without that
 * being a seek: an engine may report a slightly different time once a seek or a
 * Retry has settled.
 */
const SEEK_TOLERANCE_MS = 100;

/** The open Translation pop-up. */
export interface PopUp {
  readonly word: ClickedWord;
  /**
   * Follow the Translation sources there are, in their order; empty when none has
   * a Tab. A Tab stays the same object as long as its source is there. One with an
   * article also outlasts it when another tab has taken it away or replaced it
   * (POP-27).
   */
  readonly tabs: Observable<readonly PopUpTab[]>;
  /**
   * The id of the Tab that is open until the user chooses one, which only the UI
   * knows of: the first that has a result or still looks it up, otherwise the
   * first (POP-10). So it may move on while the lookups run, but not away from an
   * article because of what another tab changes (POP-27); null without Tabs.
   */
  readonly openTab: Observable<string | null>;
}

/** What the commands may do with the Translation pop-up. */
export interface PopUpControls {
  isOpen(): boolean;
  /**
   * Opens the pop-up for `word`, or puts it into the open one, and starts its
   * lookups; a video that plays pauses. It does nothing for a Word that has left
   * the screen since the click (POP-23).
   */
  open(word: ClickedWord): void;
  /**
   * Looks the Word up again in the Tab with this id whose lookup has failed
   * (POP-13); does nothing without such a Tab in an open pop-up.
   */
  retryLookup(id: string): void;
  /**
   * Closes the pop-up and plays on if the video was playing at the first click
   * (POP-8). It gives the promise of that, so that a refusal fails the command.
   */
  close(): Promise<void> | undefined;
  /**
   * Closes the pop-up and leaves the video as it is. What moves or plays the
   * video calls it first: a Cue that ends by that must not play the video on.
   */
  abandon(): void;
}

/** The Translation pop-up as its Playback session sees it. */
export interface PopUpController extends PopUpControls {
  /** null while it is closed. */
  readonly popUp: Observable<PopUp | null>;
}

/** What the Translation pop-up needs of its Playback session. */
export interface PopUpDependencies {
  readonly playback: Observable<Playback>;
  readonly tracks: SessionTracks["tracks"];
  /** In the order of their Tabs. */
  readonly sourceTypes: readonly TranslationSourceType[];
  readonly reporter: Reporter;
  /** Pauses the video and lets it stand at `timeMs`. */
  pauseAt(timeMs: number): void;
  /** Plays the video on; rejects when the platform refuses to play. */
  resume(): Promise<void>;
}

/** The Translation pop-up of a session; it is closed. */
export function createPopUp({
  playback,
  tracks,
  sourceTypes,
  reporter,
  pauseAt,
  resume,
}: PopUpDependencies): PopUpController {
  const popUp = createValue<PopUp | null>(null);
  /** Whether the video played at the first click of the open pop-up (POP-8). */
  let wasPlaying = false;
  /**
   * The Tabs of the open pop-up, and what ends the following of its Word; null
   * while it is closed.
   */
  let opened: { tabs: OpenTabs; unfollow: () => void } | null = null;

  /** Stops following the Word opened last and cancels its lookups (ARCH-23). */
  const releaseWord = (): void => {
    opened?.unfollow();
    opened?.tabs.close();
    opened = null;
  };

  /** Whether the user can see `word` now (POP-23). */
  const isOnScreen = ({ track: number, cue }: ClickedWord): boolean => {
    const track = read(tracks[number]);
    return (
      track !== null &&
      read(track.visible) &&
      read(track.activeCues).includes(cue)
    );
  };

  /** Closes the pop-up and leaves the video alone. */
  const abandon = (): void => {
    releaseWord();
    popUp.set(null);
  };

  /** Closes the pop-up as `PopUpControls.close` says. */
  const close = (): Promise<void> | undefined => {
    if (!popUp.get()) return undefined;
    abandon();
    return wasPlaying ? resume() : undefined;
  };

  /**
   * Closes the pop-up once `word`, which is on the screen, no longer is, or once
   * the video plays or is sought without a command. Returns the function that
   * ends this.
   */
  const follow = (word: ClickedWord): (() => void) => {
    const atStart = read(playback);
    let { paused } = atStart;
    /** Where the video stands paused; undefined until the engine says it is. */
    let pausedAtMs = paused ? atStart.timeMs : undefined;
    /**
     * Whether the paused video has been moved. No command does that while the
     * pop-up is open, so it is a seek, as by the media controls (POP-8).
     */
    const hasMoved = (now: Playback): boolean =>
      now.paused &&
      pausedAtMs !== undefined &&
      Math.abs(now.timeMs - pausedAtMs) > SEEK_TOLERANCE_MS;
    /** Closes the pop-up for a seek (POP-8) or a Word that has gone (POP-23). */
    const check = () => {
      // The tracks learn of a seek first, and it must not play the video on.
      if (hasMoved(read(playback))) return abandon();
      if (isOnScreen(word)) return;
      // No command waits for the playback, so nobody else would report it.
      close()?.catch((cause: unknown) =>
        reporter.report(UNEXPECTED_ERROR, cause),
      );
    };
    const track = read(tracks[word.track]);
    const endings = [
      onChange(tracks[word.track], check),
      onChange(playback, (now) => {
        // A Retry leaves the video paused, and so does closing after it (PLAY-24).
        if (now.error) wasPlaying = false;
        // Not every "playing": an engine may report that before its own pause.
        const hasStarted = paused && !now.paused;
        paused = now.paused;
        if (now.paused) pausedAtMs ??= now.timeMs;
        if (hasStarted || hasMoved(now)) abandon();
      }),
    ];
    if (track) {
      endings.push(
        onChange(track.visible, check),
        onChange(track.activeCues, check),
      );
    }
    return () => endings.forEach((end) => end());
  };

  return {
    popUp,
    isOpen: () => popUp.get() !== null,
    open(word) {
      if (!isOnScreen(word)) return;
      if (!popUp.get()) {
        const { paused, timeMs } = read(playback);
        wasPlaying = !paused;
        if (wasPlaying) pauseAt(timeMs);
      }
      releaseWord();
      const unfollow = follow(word);
      const newTabs = openTabs(word, { sourceTypes, reporter });
      opened = { tabs: newTabs, unfollow };
      const { tabs, openTab } = newTabs;
      popUp.set({ word, tabs, openTab });
    },
    retryLookup: (id) => opened?.tabs.retry(id),
    close,
    abandon,
  };
}
