// When the Video state of an open Playback session is written (STORE-10,
// STORE-11).
import type { Clock } from "./clock.ts";
import type { Observable } from "./observable.ts";
import type { Playback } from "./player-engine.ts";
import type { VideoState } from "./records.ts";

/** How old the stored position may get during playback (STORE-11). */
const SAVE_INTERVAL_MS = 5000;

/** A Playback session as what saves it sees it. */
export interface SessionToSave {
  readonly playback: Observable<Playback>;
  /** All that is remembered of the video, as it is now. */
  state(): VideoState;
}

/** Saves one Playback session. */
export interface SessionSaver {
  /**
   * Writes the state as it is at the call. Resolves once the write has settled,
   * and never rejects: a failed write is reported where it is made (STORE-15).
   */
  save(): Promise<void>;
  /** Writes the state for the last time; nothing is written later. */
  close(): void;
}

/** For a video whose Video state must not be written (OPEN-12). */
export const NEVER_SAVES: SessionSaver = {
  save: () => Promise.resolve(),
  close() {},
};

/** Saves `session` with `write`, which never rejects. */
export function createSessionSaver(
  { playback, state }: SessionToSave,
  {
    clock,
    write,
  }: { clock: Clock; write: (state: VideoState) => Promise<void> },
): SessionSaver {
  /** Writes the Video state as it is at the call. */
  const save = () => write(state());
  /** Ends the regular writes begun last. */
  let stop = () => {};
  /** Writes regularly from now on, until `stop` is called. */
  const start = () => {
    let running = true;
    let cancel: () => void;
    /** Waits anew only once a write has settled: slow ones never pile up. */
    const wait = () => {
      // It may have been stopped while the write went on.
      if (!running) return;
      cancel = clock.after(SAVE_INTERVAL_MS, () => void save().then(wait));
    };
    wait();
    stop = () => {
      running = false;
      cancel();
    };
  };
  /** What was reported last; a session begins paused (OPEN-16). */
  let paused = true;
  const unfollow = playback.subscribe((reported) => {
    if (reported.paused === paused) return;
    paused = reported.paused;
    if (!paused) return start();
    stop();
    void save();
  });
  return {
    save,
    close() {
      unfollow();
      stop();
      void save();
    },
  };
}
