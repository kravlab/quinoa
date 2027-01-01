// THROWAWAY PROTOTYPE. Plays what the Worker converts in one <video>, through
// Media Source Extensions, and has it convert on from where the user seeks to.
import { playableTypes } from "./codecs.js";
import { TrackFeed } from "./track-feed.js";

/** Seconds of watched video that stay in the buffer, and when it is trimmed. */
const KEEP_BEHIND = 10;
const TRIM_AT = 30;

/** Milliseconds between two looks at the position. */
const TICK_MS = 250;

/** Filter Workers in full resolution, unless a trial asks for another number. */
const FILTER_WORKERS = 2;

/**
 * Emits `change` when there is something new to show, and `problem` with the
 * error in `detail`.
 */
export class Player extends EventTarget {
  /**
   * @param video the <video> element
   * @param only FFmpeg's names of the codecs to keep to, for tests
   */
  constructor(video, only) {
    super();
    this.video = video;
    this.only = only;
    this.scale = 1;
    this.session = 0;
    this.stops = { count: 0, seconds: 0 };
    this.worker = new Worker("./worker.js", { type: "module" });
    this.worker.onmessage = ({ data }) => this.#receive(data);
    this.worker.onerror = (event) =>
      this.#problem(new Error(`Worker: ${event.message}`));

    video.addEventListener("seeking", () => this.#seeking());
    video.addEventListener("seeked", () => {
      if (this.seekStart === undefined) return;
      this.lastSeek = (performance.now() - this.seekStart) / 1000;
      this.seekStart = undefined;
    });
    video.addEventListener("waiting", () => this.#stopBegins());
    for (const name of ["playing", "pause", "ended", "seeking", "emptied"]) {
      video.addEventListener(name, () => this.#stopEnds());
    }
    video.addEventListener("playing", () => {
      this.settled = !video.seeking;
    });
    video.addEventListener("error", () => {
      const { code, message } = video.error;
      this.#problem(new Error(`<video> error ${code}: ${message}`));
    });
    setInterval(() => this.#tick(), TICK_MS);
  }

  /** Opens `blob` and converts its beginning; resolves with what it holds. */
  async load(blob) {
    this.session++;
    this.blob = blob;
    this.feeds = undefined;
    this.media = undefined;
    this.choice = undefined;
    this.progress = undefined;
    this.info = undefined;
    this.info = await new Promise((resolve, reject) => {
      this.opened = { resolve, reject };
      const playable = playableTypes();
      this.worker.postMessage({ type: "open", blob, playable, only: this.only });
    });
    const media = new MediaSource();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = URL.createObjectURL(media);
    await new Promise((resolve) => {
      media.addEventListener("sourceopen", resolve, { once: true });
      this.video.src = this.url;
    });
    media.duration = this.info.duration;
    this.media = media;
    this.resetNumbers();
    this.convert({ from: 0 });
    return this.info;
  }

  /** Forgets the stops counted so far; those of the element stay. */
  resetNumbers() {
    this.stops = { count: 0, seconds: 0 };
    this.stopStart = undefined;
    this.lastSeek = undefined;
    const { droppedVideoFrames, totalVideoFrames } =
      this.video.getVideoPlaybackQuality();
    this.framesBefore = { droppedVideoFrames, totalVideoFrames };
  }

  /** Frames dropped and frames due since `resetNumbers`. */
  get frames() {
    const now = this.video.getVideoPlaybackQuality();
    const before = this.framesBefore ?? now;
    return {
      dropped: now.droppedVideoFrames - before.droppedVideoFrames,
      total: now.totalVideoFrames - before.totalVideoFrames,
    };
  }

  /** Seconds that can be played on from the position. */
  get ahead() {
    const { buffered, currentTime } = this.video;
    for (let index = 0; index < buffered.length; index++) {
      const from = buffered.start(index) - 0.1;
      const to = buffered.end(index);
      if (currentTime >= from && currentTime <= to) return to - currentTime;
    }
    return 0;
  }

  /**
   * Empties the buffer and converts from `from`, up to `until` if given;
   * `unlimited` does not wait for playback. `filterWorkers`, one or two, counts
   * in full resolution only; otherwise one is at work, if any. Resolves when all
   * is in the buffer, with the milliseconds it took, or with undefined when
   * another one came.
   */
  convert({ from, until, unlimited, filterWorkers = FILTER_WORKERS }) {
    this.session++;
    this.from = from;
    this.convertedTo = from;
    this.settled = false;
    this.finished?.(undefined);
    for (const feed of Object.values(this.feeds ?? {})) feed.clear();
    const start = performance.now();
    return new Promise((resolve) => {
      this.finished = (result) => {
        this.finished = undefined;
        resolve(
          result && { ...result, milliseconds: performance.now() - start },
        );
      };
      this.untilEnd = until === undefined;
      this.worker.postMessage({
        type: "convert",
        session: this.session,
        from,
        until,
        unlimited,
        scale: this.scale,
        filterWorkers: this.scale === 1 ? filterWorkers : 1,
      });
    });
  }

  /**
   * Goes to `time` and converts anew from there, whatever is in the buffer. The
   * old content leaves first, or playback would go on with it.
   */
  async restart(time) {
    this.convert({ from: this.#within(time) });
    const feeds = Object.values(this.feeds ?? {});
    await Promise.all(feeds.map((feed) => feed.idle()));
    this.converting = true;
    this.video.currentTime = time;
  }

  /** `time`, or a bit earlier at the very end: no picture starts there. */
  #within(time) {
    return Math.max(0, Math.min(time, this.info.duration - 0.5));
  }

  #seeking() {
    if (!this.media) return;
    const { currentTime, buffered } = this.video;
    this.seekStart = performance.now();
    this.settled = false;
    if (this.converting) {
      this.converting = false;
      return;
    }
    const from = buffered.length > 0 ? buffered.start(0) : this.from;
    const to = Math.max(
      this.convertedTo,
      buffered.length > 0 ? buffered.end(buffered.length - 1) : 0,
    );
    const inside = currentTime >= from - 0.05 && currentTime <= to;
    if (inside) this.#sendPosition();
    else this.convert({ from: this.#within(currentTime) });
  }

  #stopBegins() {
    const { video } = this;
    if (!this.settled || video.seeking || video.ended || video.paused) return;
    // Sound and picture do not end together; that is no stop.
    if (video.currentTime > video.duration - 0.5) return;
    this.stopStart = performance.now();
    this.stops.count++;
  }

  #stopEnds() {
    if (this.stopStart === undefined) return;
    this.stops.seconds += (performance.now() - this.stopStart) / 1000;
    this.stopStart = undefined;
  }

  #sendPosition() {
    this.worker.postMessage({ type: "position", time: this.video.currentTime });
  }

  #tick() {
    if (!this.media) return;
    this.#sendPosition();
    const { buffered, currentTime } = this.video;
    // Removing would open an ended stream again, and playback would not end.
    if (
      this.media.readyState === "open" &&
      !this.video.seeking &&
      buffered.length > 0 &&
      currentTime - buffered.start(0) > TRIM_AT
    ) {
      for (const feed of Object.values(this.feeds ?? {})) {
        feed.remove(0, currentTime - KEEP_BEHIND);
      }
    }
    this.dispatchEvent(new Event("change"));
  }

  #receive(message) {
    if (message.type === "opened") {
      this.opened.resolve(message.info);
      return;
    }
    if (message.type === "error" && message.session === undefined) {
      this.opened?.reject(new Error(message.text));
      return;
    }
    if (message.session !== this.session) return;
    if (message.type === "error") {
      this.#problem(new Error(message.text));
      this.finished?.(undefined);
    }
    if (message.type === "started") this.#started(message);
    if (message.type === "segment") {
      if (message.kind === "video" && message.to) {
        this.convertedTo = message.to;
      }
      this.feeds[message.kind].append(message.bytes);
    }
    if (message.type === "progress" || message.type === "done") {
      this.progress = message;
    }
    if (message.type === "done") this.#done(message);
  }

  /** Makes the buffers for the codecs that the Worker chose. */
  #started(choice) {
    this.choice = choice;
    try {
      if (!this.feeds) {
        const feeds = {};
        for (const kind of ["video", "audio"]) {
          if (!choice[kind]) continue;
          feeds[kind] = new TrackFeed(
            this.media,
            choice[kind].mime,
            this.video,
            (error) => this.#problem(error),
          );
        }
        this.feeds = feeds;
      }
      for (const [kind, feed] of Object.entries(this.feeds)) {
        feed.setMime(choice[kind].mime);
      }
    } catch (error) {
      this.#problem(error);
    }
  }

  async #done(message) {
    const { session, media } = this;
    await Promise.all(Object.values(this.feeds).map((feed) => feed.idle()));
    if (session !== this.session) return;
    if (this.untilEnd && media.readyState === "open") media.endOfStream();
    this.finished?.(message);
  }

  #problem(error) {
    this.dispatchEvent(new CustomEvent("problem", { detail: error }));
  }
}
