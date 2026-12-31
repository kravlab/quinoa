// What a `<video>` element is to do once it has loaded its video again.
import type { Playback } from "../core/player-engine.ts";
import { untilEvent } from "./load-metadata.ts";

/** Whoever waits for the video to start playing. */
interface Starting {
  readonly promise: Promise<void>;
  readonly resolve: () => void;
  readonly reject: (cause: unknown) => void;
}

/**
 * The state of a video while its element loads it again, in the place of that of
 * the element, which goes back to the start and pauses. It is what the engine
 * reports meanwhile; what the user does changes it, and `restore` brings the
 * element to it.
 */
export class HeldPlayback {
  readonly #video: HTMLVideoElement;
  readonly #changed: () => void;
  #playback: Playback;
  #starting: Starting | null = null;
  /** How often `pause` was called, which tells why the element did not start. */
  #pauses = 0;

  /**
   * Holds `playback`, the state of `video` before it loads again. `changed` is
   * called whenever another one is held.
   */
  constructor(
    video: HTMLVideoElement,
    playback: Playback,
    changed: () => void,
  ) {
    this.#video = video;
    this.#changed = changed;
    // At the end the element may not have paused yet, and would start again.
    this.#playback = { ...playback, paused: playback.paused || playback.ended };
  }

  /** What to report of the video. */
  get playback(): Playback {
    return this.#playback;
  }

  /** Holds another state from now on. */
  #change(change: Partial<Playback>): void {
    this.#playback = { ...this.#playback, ...change };
    this.#changed();
  }

  /** As `PlayerEngine.play`, whose promise waits for the element to start. */
  play(): Promise<void> {
    const { ended, error } = this.#playback;
    if (error) return Promise.resolve();
    const restart = ended ? { timeMs: 0 } : {};
    this.#change({ ...restart, paused: false, ended: false });
    return this.untilStarted();
  }

  /** As the promise of `play`, for one that was called before the video was held. */
  untilStarted(): Promise<void> {
    if (this.#playback.paused) return Promise.resolve();
    this.#starting ??= startOfPlaying();
    return this.#starting.promise;
  }

  /** As `PlayerEngine.pause`. */
  pause(): void {
    this.#pauses += 1;
    // It may be about to start.
    this.#video.pause();
    this.#change({ paused: true });
    this.release();
  }

  /** As `PlayerEngine.seekTo`. */
  seekTo(ms: number): void {
    const { durationMs } = this.#playback;
    const ended = durationMs !== null && ms >= durationMs;
    this.#change({ timeMs: ms, ended });
  }

  /** Stays for good, paused with an error: the element has nothing to go on with. */
  fail(cause: unknown): void {
    this.#change({ paused: true, error: { cause } });
    this.release();
  }

  /** Tells whoever waits for the start that there is nothing to wait for any more. */
  release(): void {
    this.#starting?.resolve();
    this.#starting = null;
  }

  /**
   * Brings the element, which has loaded the video, to the state held here, also
   * when that changes on the way. Rejects with an error of the element, or with
   * `signal.reason`.
   */
  async restore(signal: AbortSignal): Promise<void> {
    const video = this.#video;
    let atMs = video.currentTime * 1000;
    for (;;) {
      const { timeMs, ended, paused } = this.#playback;
      if (atMs !== timeMs) {
        atMs = timeMs;
        await untilEvent(video, "seeked", signal, () => {
          // A time taken back to seconds can fall short of the duration.
          video.currentTime = ended ? video.duration : timeMs / 1000;
        });
      } else if (!paused && video.paused && !video.ended) {
        await this.#start(signal);
      } else {
        return;
      }
    }
  }

  /**
   * Lets the element play. When it does not start, because the browser refuses or
   * pauses it by itself, the video is held paused: it can be played again.
   */
  async #start(signal: AbortSignal): Promise<void> {
    const video = this.#video;
    const pauses = this.#pauses;
    try {
      await untilEvent(video, "playing", signal, () => video.play());
    } catch (cause) {
      signal.throwIfAborted();
      if (video.error) throw cause;
      // The user may have it play again since.
      if (this.#pauses !== pauses) return;
      this.#change({ paused: true });
      // As `PlayerEngine.play`: only a refusal is a failure.
      if ((cause as Error).name !== "AbortError") this.#starting?.reject(cause);
      this.release();
    }
  }
}

/** A Starting that nobody has settled yet. */
function startOfPlaying(): Starting {
  let resolve!: Starting["resolve"];
  let reject!: Starting["reject"];
  const promise = new Promise<void>((onStart, onRefusal) => {
    resolve = onStart;
    reject = onRefusal;
  });
  return { promise, resolve, reject };
}
