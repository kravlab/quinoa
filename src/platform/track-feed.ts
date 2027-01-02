// One SourceBuffer and the work that waits for it.
import { TIMESTAMP_SHIFT } from "./worker/conversion/conversion-messages.ts";

/** Milliseconds until a full buffer is tried again. */
const RETRY_MS = 500;

/** Something to do to a SourceBuffer. */
type Work =
  | {
      readonly append: Uint8Array<ArrayBuffer>;
      /** Where it is put, in seconds; undefined when its bytes tell. */
      readonly start: number | undefined;
    }
  | { readonly remove: readonly [from: number, to: number] };

/** Does one thing after another to a SourceBuffer, which allows no two at once. */
export class TrackFeed {
  readonly #buffer: SourceBuffer;
  readonly #makeRoom: () => boolean;
  readonly #onError: (cause: unknown) => void;
  #queue: Work[] = [];
  /** Who waits until nothing is left to do. */
  #waiting: (() => void)[] = [];
  /** The next try to append to a full buffer; null while there is none. */
  #retry: ReturnType<typeof setTimeout> | null = null;

  /**
   * Adds a SourceBuffer for `mimeType` to `media`. `makeRoom` is called when it is full,
   * to call `removeBefore`; it gives whether anything could go.
   */
  constructor(
    media: MediaSource,
    mimeType: string,
    makeRoom: () => boolean,
    onError: (cause: unknown) => void,
  ) {
    this.#makeRoom = makeRoom;
    this.#onError = onError;
    this.#buffer = media.addSourceBuffer(mimeType);
    this.#buffer.timestampOffset = -TIMESTAMP_SHIFT;
    this.#buffer.addEventListener("updateend", () => this.#next());
    this.#buffer.addEventListener("error", () =>
      onError(new Error(`The browser refused a fragment of ${mimeType}.`)),
    );
  }

  /** Adds a fragment; at `start` seconds, if its bytes do not tell where. */
  append(bytes: Uint8Array<ArrayBuffer>, start?: number): void {
    this.#push({ append: bytes, start });
  }

  /** Takes out what is before `time`; first of all, as a fragment may wait for room. */
  removeBefore(time: number): void {
    if (time <= 0) return;
    this.#queue.unshift({ remove: [0, time] });
    this.#stopRetrying();
    if (!this.#buffer.updating) this.#next();
  }

  /** Forgets what waits, and takes everything out. */
  clear(): void {
    this.#queue = [];
    this.#push({ remove: [0, Infinity] });
  }

  /** Resolves when nothing waits any more. */
  idle(): Promise<void> {
    if (!this.#buffer.updating && this.#queue.length === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => this.#waiting.push(resolve));
  }

  /** Does nothing any more. */
  close(): void {
    this.#queue = [];
    this.#stopRetrying();
  }

  /** Forgets the next try. */
  #stopRetrying(): void {
    if (this.#retry !== null) clearTimeout(this.#retry);
    this.#retry = null;
  }

  /** Puts `work` behind what waits. */
  #push(work: Work): void {
    this.#queue.push(work);
    const isAlone = this.#queue.length === 1;
    // What waits for room must not keep out what makes room.
    if (isAlone) this.#stopRetrying();
    if (!this.#buffer.updating && this.#retry === null) this.#next();
  }

  /** Does what can be done now. */
  #next(): void {
    while (!this.#buffer.updating) {
      const work = this.#queue[0];
      if (!work) break;
      try {
        if ("append" in work) this.#add(work.append, work.start);
        else this.#buffer.remove(...work.remove);
        this.#queue.shift();
      } catch (cause) {
        if ((cause as DOMException).name === "QuotaExceededError") {
          this.#whenFull();
          return;
        }
        this.#queue = [];
        this.#onError(cause);
      }
    }
    if (!this.#buffer.updating) {
      for (const resolve of this.#waiting.splice(0)) resolve();
    }
  }

  /** Starts to append `bytes`, at `start` if that is given. */
  #add(bytes: Uint8Array<ArrayBuffer>, start: number | undefined): void {
    if (start !== undefined) this.#buffer.timestampOffset = start;
    this.#buffer.appendBuffer(bytes);
  }

  /** Has what was watched taken out, or waits for playback to get further. */
  #whenFull(): void {
    if (this.#makeRoom()) return;
    this.#retry = setTimeout(() => {
      this.#retry = null;
      this.#next();
    }, RETRY_MS);
  }
}
