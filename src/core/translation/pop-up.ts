// The Translation pop-up of a Playback session: the Word it is open for, and when
// it closes and plays the video on (POP-7, POP-8, POP-23).
import { createValue, read, type Observable } from "../observable.ts";
import { Superseded } from "../open-engine.ts";
import type { Playback } from "../player-engine.ts";
import type { Reporter } from "../reporter.ts";
import type { SessionTracks } from "../subtitles/session-tracks.ts";
import type { ClickedWord } from "../subtitles/words.ts";
import { openTabs, UNEXPECTED_ERROR, type PopUpTab } from "./pop-up-tabs.ts";
import type { TranslationSourceType } from "./translation-source.ts";

/** The open Translation pop-up. */
export interface PopUp {
  readonly word: ClickedWord;
  /** As the sources were at the click; empty when no dictionary has a Tab. */
  readonly tabs: readonly PopUpTab[];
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

/**
 * Calls `run` for every change of `observable`, but not for the value it holds
 * now; returns the function that ends it. So `run` can end it by itself, which
 * a callback that `subscribe` makes before it returns cannot.
 */
function onChange<T>(
  observable: Observable<T>,
  run: (value: T) => void,
): () => void {
  let subscribed = false;
  const unsubscribe = observable.subscribe((value) => {
    if (subscribed) run(value);
  });
  subscribed = true;
  return unsubscribe;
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
  /** Stops following the Word opened last and cancels its lookups (ARCH-23). */
  let letGo = (): void => {};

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
    letGo();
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
   * the video plays without a command. Returns the function that ends this.
   */
  const follow = (word: ClickedWord): (() => void) => {
    const check = () => {
      if (isOnScreen(word)) return;
      // No command waits for the playback, so nobody else would report it.
      close()?.catch((cause: unknown) =>
        reporter.report(UNEXPECTED_ERROR, cause),
      );
    };
    const track = read(tracks[word.track]);
    let { paused } = read(playback);
    const endings = [
      onChange(tracks[word.track], check),
      onChange(playback, (now) => {
        // A Retry leaves the video paused, and so does closing after it (PLAY-24).
        if (now.error) wasPlaying = false;
        // Not every "playing": an engine may report that before its own pause.
        const hasStarted = paused && !now.paused;
        paused = now.paused;
        if (hasStarted) abandon();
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
      letGo();
      const unfollow = follow(word);
      const lookups = new AbortController();
      letGo = () => {
        unfollow();
        lookups.abort(new Superseded());
      };
      const { signal } = lookups;
      const tabs = openTabs(word, { sourceTypes, reporter, signal });
      popUp.set({ word, tabs });
    },
    close,
    abandon,
  };
}
