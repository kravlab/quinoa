// THROWAWAY PROTOTYPE. One SourceBuffer and the work that waits for it.

/** Seconds of watched video that stay when the buffer is full. */
const KEEP_WHEN_FULL = 3;

/** Milliseconds until a full buffer is tried again. */
const RETRY_MS = 500;

/** Does one thing after another to a SourceBuffer, which allows no two at once. */
export class TrackFeed {
  /**
   * @param mediaSource where the SourceBuffer is added
   * @param mime what it takes
   * @param video the element, for the position
   * @param onError gets what goes wrong
   */
  constructor(mediaSource, mime, video, onError) {
    this.mime = mime;
    this.video = video;
    this.onError = onError;
    this.queue = [];
    this.waiting = [];
    this.timesFull = 0;
    this.buffer = mediaSource.addSourceBuffer(mime);
    this.buffer.addEventListener("updateend", () => this.#next());
    this.buffer.addEventListener("error", () =>
      onError(new Error(`The SourceBuffer of ${mime} refused the data`)),
    );
  }

  /** Changes to another codec, when it is another one. */
  setMime(mime) {
    if (mime === this.mime) return;
    this.mime = mime;
    this.#push({ changeTo: mime });
  }

  append(bytes) {
    this.#push({ bytes });
  }

  remove(from, to) {
    if (to > from) this.#push({ remove: [from, to] });
  }

  /** Forgets what waits, and empties the buffer. */
  clear() {
    this.queue.length = 0;
    this.#push({ remove: [0, Infinity] });
  }

  /** Resolves when nothing waits any more. */
  idle() {
    if (!this.buffer.updating && this.queue.length === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => this.waiting.push(resolve));
  }

  #push(work) {
    this.queue.push(work);
    if (!this.buffer.updating && !this.retry) this.#next();
  }

  #next() {
    while (!this.buffer.updating && this.queue.length > 0) {
      const work = this.queue[0];
      try {
        if (work.bytes) this.buffer.appendBuffer(work.bytes);
        if (work.remove) this.buffer.remove(...work.remove);
        if (work.changeTo) this.buffer.changeType(work.changeTo);
        this.queue.shift();
      } catch (error) {
        if (error.name === "QuotaExceededError") {
          this.#makeRoom();
          return;
        }
        this.queue.length = 0;
        this.onError(error);
      }
    }
    if (!this.buffer.updating && this.queue.length === 0) {
      for (const resolve of this.waiting.splice(0)) resolve();
    }
  }

  /** Drops what was watched, or waits for playback to get further. */
  #makeRoom() {
    this.timesFull++;
    const { buffered } = this.buffer;
    const keepFrom = this.video.currentTime - KEEP_WHEN_FULL;
    if (buffered.length > 0 && buffered.start(0) < keepFrom - 1) {
      this.buffer.remove(0, keepFrom);
      return;
    }
    this.retry = setTimeout(() => {
      this.retry = undefined;
      this.#next();
    }, RETRY_MS);
  }
}
