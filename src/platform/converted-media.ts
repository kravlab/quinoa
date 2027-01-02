// What a `<video>` element plays of a converted file: the stretch around the position,
// through Media Source Extensions (ADR 0005, D6).
import { ConversionWorkerClient } from "./conversion-worker-client.ts";
import { untilEvent } from "./load-metadata.ts";
import { TrackFeed } from "./track-feed.ts";
import type {
  OpenedFile,
  TrackKind,
} from "./worker/conversion/conversion-messages.ts";

/** Seconds behind the position that stay, and how many there are when some leave. */
const KEPT_BEHIND = 10;
const TRIMMED_AT = 30;

/** As `KEPT_BEHIND`, when the browser has no room for more. */
const KEPT_WHEN_FULL = 3;

/** No picture starts at the very end, so the conversion starts this much earlier. */
const LAST_START = 0.5;

/**
 * A start before this is moved to 0, in seconds. Chrome takes a buffer that starts within
 * the first second for the beginning of the file, and would show its first picture for
 * every position before it, without waiting for what belongs there.
 */
const FIRST_SECOND = 1;

/** A position this little before the converted stretch is in it, in seconds. */
const ROUNDING = 0.001;

/** A buffer may start this much after the converted stretch, as sound comes in pieces. */
const LATE_START = 0.5;

/**
 * The duration is a multiple of 1 s by this, which is exact as a number and in whole
 * microseconds. Chrome cuts a position to those: one moved to a duration of 8.04 s
 * would stand at 8.039999 s, and so not at the end.
 */
const EXACT_STEPS = 64;

/** A file that is converted while `video` plays it. */
export class ConvertedMedia {
  readonly #video: HTMLVideoElement;
  readonly #onFailure: (cause: unknown) => void;
  readonly #client: ConversionWorkerClient;
  readonly #media = new MediaSource();
  #feeds: Partial<Record<TrackKind, TrackFeed>> = {};
  /** Where the stretch starts that is converted or about to be, in seconds. */
  #start = 0;
  /**
   * How far each track of it is converted. In a hole of the file the picture is far
   * ahead, as its last one lasts until the next, and the sound is still to come.
   */
  #ends: Partial<Record<TrackKind, number>> = {};
  /**
   * When the keyframes in the buffer are shown, in seconds. What is taken out ends at
   * one, as the pictures after it cannot be shown without it.
   */
  #keyframes: number[] = [];
  /** Counts the runs, each of which starts a new stretch. */
  #run = 0;
  /** The run has got to the end of the file. */
  #isComplete = false;
  /** Fires with the cause of a failure before the video has opened. */
  readonly #failure = new AbortController();
  #hasOpened = false;

  /** Starts the Worker. `onFailure` is told what ends playback. */
  constructor(video: HTMLVideoElement, onFailure: (cause: unknown) => void) {
    this.#video = video;
    this.#onFailure = onFailure;
    this.#client = new ConversionWorkerClient({
      fragment: (kind, bytes, to, keyframes, start) => {
        this.#ends[kind] = to;
        if (kind === "video") this.#keyframes.push(...keyframes);
        this.#feeds[kind]?.append(bytes, start);
      },
      done: () => void this.#finish(),
      failed: (cause) => this.#fail(cause),
    });
  }

  /** As `ConversionWorkerClient.open`. */
  read(file: File, defaultAudio: readonly number[]): Promise<OpenedFile> {
    return this.#client.open(file, defaultAudio);
  }

  /**
   * Has the element load the beginning of what `read` has opened, and resolves when its
   * metadata is there. From then until `signal` fires it converts from where the element
   * moves to. Rejects with the cause of a failure or with `signal.reason`.
   */
  async load(opened: OpenedFile, signal: AbortSignal): Promise<void> {
    const video = this.#video;
    const until = AbortSignal.any([signal, this.#failure.signal]);
    await untilEvent(video, "loadedmetadata", until, () => {
      this.#media.addEventListener("sourceopen", () => this.#begin(opened), {
        once: true,
      });
      video.src = URL.createObjectURL(this.#media);
    });
    this.#hasOpened = true;
  }

  /** Makes a buffer for each track, and converts the beginning. */
  #begin({ duration, mimeTypes }: OpenedFile): void {
    try {
      const steps = Math.ceil((duration ?? Infinity) * EXACT_STEPS);
      this.#media.duration = steps / EXACT_STEPS;
      for (const kind of ["video", "audio"] as const) {
        const mimeType = mimeTypes[kind];
        if (mimeType === null) continue;
        this.#feeds[kind] = new TrackFeed(
          this.#media,
          mimeType,
          () => this.#makeRoom(),
          (cause) => this.#fail(cause),
        );
      }
    } catch (cause) {
      this.#fail(cause);
      return;
    }
    this.#client.convert(0);
  }

  /** The element has started to move to another position. */
  moved(): void {
    const { currentTime } = this.#video;
    const isInside =
      currentTime >= this.#start - ROUNDING &&
      (currentTime <= this.#end || this.#isComplete) &&
      currentTime >= this.#evictedTo();
    if (isInside) this.#client.moveTo(currentTime);
    else this.#convertFrom(currentTime);
  }

  /** Seconds up to which every track is converted. */
  get #end(): number {
    const kinds = Object.keys(this.#feeds) as TrackKind[];
    return Math.min(...kinds.map((kind) => this.#ends[kind] ?? this.#start));
  }

  /**
   * The time before which the browser has taken out the converted stretch by itself, as
   * it may when it needs room; 0 when it has not.
   */
  #evictedTo(): number {
    const { buffered } = this.#video;
    const start = buffered.length > 0 ? buffered.start(0) : 0;
    return start > this.#start + LATE_START ? start : 0;
  }

  /** Playback has gone on, which lets the conversion do so, and old pictures go. */
  wentOn(): void {
    const { currentTime, seeking } = this.#video;
    this.#client.moveTo(currentTime);
    // Taking something out would open a complete stream again, and it would not end.
    if (seeking || this.#isComplete) return;
    if (currentTime - this.#start <= TRIMMED_AT) return;
    this.#letGo(currentTime - KEPT_BEHIND);
  }

  /** Converts anew what is at `time` and after it; what is in the buffers leaves. */
  #convertFrom(time: number): void {
    const latest = Math.min(time, this.#media.duration - LAST_START);
    const from = latest < FIRST_SECOND ? 0 : latest;
    this.#run += 1;
    this.#start = from;
    this.#ends = {};
    this.#keyframes = [];
    this.#isComplete = false;
    for (const feed of Object.values(this.#feeds)) feed.clear();
    this.#client.convert(from);
  }

  /** Gives up what a full buffer can do without; returns whether there was something. */
  #makeRoom(): boolean {
    const { currentTime, readyState } = this.#video;
    if (this.#letGo(currentTime - KEPT_WHEN_FULL)) return true;
    // Playback that waits for more would wait for good.
    const isWaiting = readyState < HTMLMediaElement.HAVE_FUTURE_DATA;
    return isWaiting && this.#letGo(currentTime);
  }

  /**
   * Takes out what is not needed to show `time` and later; of every track, as no one is
   * of use without the others. Returns whether there was something.
   */
  #letGo(time: number): boolean {
    const first = this.#keyframes.findLastIndex((shown) => shown <= time);
    const keyframe = this.#keyframes[first];
    if (keyframe === undefined || keyframe <= this.#start) return false;
    this.#keyframes.splice(0, first);
    this.#start = keyframe;
    for (const feed of Object.values(this.#feeds)) {
      // The browser may have rounded the time of the keyframe down.
      feed.removeBefore(keyframe - ROUNDING);
    }
    return true;
  }

  /** Tells the element that nothing follows, once it has got everything. */
  async #finish(): Promise<void> {
    const run = this.#run;
    await Promise.all(Object.values(this.#feeds).map((feed) => feed.idle()));
    if (run !== this.#run || this.#media.readyState !== "open") return;
    this.#isComplete = true;
    this.#media.endOfStream();
  }

  /** Ends the opening or playback with an error. */
  #fail(cause: unknown): void {
    if (this.#hasOpened) this.#onFailure(cause);
    else this.#failure.abort(cause);
  }

  /** Stops the Workers; the element still holds what it has. */
  close(): void {
    this.#client.end();
    for (const feed of Object.values(this.#feeds)) feed.close();
  }
}
