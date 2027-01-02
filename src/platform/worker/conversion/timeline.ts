// One timeline for a file whose timestamps start again in the middle, as those of some
// DVDs do and of transport streams that were put together. All times here are in seconds
// as the file counts them.
import { timestampOf, type LibAv, type Pointer, type Stream } from "./libav.ts";

/**
 * Seconds that a timestamp is before the one that is due when they have started again. A
 * smaller step back is a flaw of the file.
 */
const STARTED_AGAIN = 1;

/** Seconds from one marked place of the file to the next. */
const MARK_EVERY = 1;

/** A place of the file that was read. */
export interface Mark {
  /** When it is played. */
  readonly time: number;
  /** Where it is in the file, in bytes. */
  readonly position: number;
}

/** How far a stream has been read. */
interface Progress {
  /** How often the timestamps have started again by now. */
  parts: number;
  /** When its next packet is due; null before the first one. */
  next: number | null;
}

/** FFmpeg counts the times of a container in microseconds. */
export const CONTAINER_UNITS = 1e6;

/**
 * Where FFmpeg takes the file of `context` to start, and its duration, which is null when
 * the file does not tell.
 */
export async function timesOf(libav: LibAv, context: Pointer) {
  /** A time of the container in seconds; 0 when it gives none. */
  const time = (low: number, high: number) =>
    (timestampOf(libav, low, high) ?? 0) / CONTAINER_UNITS;
  const origin = time(
    await libav.AVFormatContext_start_time(context),
    await libav.AVFormatContext_start_timehi(context),
  );
  const duration = time(
    await libav.AVFormatContext_duration(context),
    await libav.AVFormatContext_durationhi(context),
  );
  return { origin, duration: duration > 0 ? duration : null };
}

/** Moves the timestamps of packets so that they go on where others have ended. */
export class Timeline {
  readonly #libav: LibAv;
  /** Seconds for a unit of the timestamps, by the index of the stream. */
  readonly #units: ReadonlyMap<number, number>;
  /** What is added to the timestamps of each part of the file, as far as it is known. */
  readonly #shifts: number[] = [0];
  readonly #marks: Mark[] = [];
  #streams = new Map<number, Progress>();
  /** Where reading has started; null for a place that timestamps were sought for. */
  #entry: Mark | null = null;
  #first: number | null = null;

  /** `streams` are all of the file. */
  constructor(libav: LibAv, streams: readonly Stream[]) {
    this.#libav = libav;
    this.#units = new Map(
      streams.map((stream) => [
        stream.index,
        stream.time_base_num / stream.time_base_den,
      ]),
    );
  }

  /**
   * The last known place before `time` in a file whose timestamps start again, so that
   * they do not lead there; null in any other file.
   */
  placeBefore(time: number): Mark | null {
    if (this.#shifts.length === 1) return null;
    return this.#marks.findLast((mark) => mark.time <= time) ?? null;
  }

  /** Reading goes on at another place: at `mark`, or at one that was sought by time. */
  enter(mark: Mark | null): void {
    this.#entry = mark;
    this.#first = null;
    this.#streams = new Map();
  }

  /**
   * When the first packet since the last `enter` is decoded; null before it has come, and
   * for a file that does not tell.
   */
  get first(): number | null {
    return this.#first;
  }

  /** When the last packets since the last `enter` end; -Infinity before the first. */
  get reached(): number {
    const ends = [...this.#streams.values()].map(({ next }) => next);
    return Math.max(...ends.map((end) => end ?? -Infinity));
  }

  /**
   * When a packet of the stream with this index is decoded, as the file tells it; null
   * when it does not.
   */
  async stampOf(index: number, packet: Pointer): Promise<number | null> {
    const libav = this.#libav;
    const unit = this.#units.get(index) ?? 0;
    const decoded = timestampOf(
      libav,
      await libav.AVPacket_dts(packet),
      await libav.AVPacket_dtshi(packet),
    );
    const isTold = decoded !== null && unit !== 0;
    return isTold ? decoded * unit : null;
  }

  /**
   * When a picture of the stream with this index is shown, if the file does not tell when
   * it is decoded: FFmpeg then does not count it for the start of the file. Else null.
   */
  async shownAt(index: number, packet: Pointer): Promise<number | null> {
    if ((await this.stampOf(index, packet)) !== null) return null;
    const libav = this.#libav;
    const shown = timestampOf(
      libav,
      await libav.AVPacket_pts(packet),
      await libav.AVPacket_ptshi(packet),
    );
    return shown === null ? null : shown * (this.#units.get(index) ?? 0);
  }

  /** Corrects the timestamps of the next packet of the stream with this index. */
  async correct(index: number, packet: Pointer): Promise<void> {
    const libav = this.#libav;
    const unit = this.#units.get(index) ?? 0;
    const stamp = await this.stampOf(index, packet);
    // Matroska tells no times of decoding, and its timestamps do not start again.
    if (stamp === null) return;
    const stream = this.#streams.get(index) ?? this.#start(index, stamp);
    while (
      stream.next !== null &&
      stamp + this.#shiftOf(stream) < stream.next - STARTED_AGAIN
    ) {
      stream.parts += 1;
      this.#shifts[stream.parts] ??= stream.next - stamp;
    }
    const shift = this.#shiftOf(stream);
    const time = stamp + shift;
    this.#first ??= time;
    const length = (await libav.AVPacket_duration(packet)) * unit;
    stream.next = Math.max(stream.next ?? time, time + length);
    await this.#mark(packet, time);
    if (shift !== 0) await this.#move(packet, Math.round(shift / unit));
  }

  /** What is added to the timestamps of the part that `stream` has got to. */
  #shiftOf({ parts }: Progress): number {
    return this.#shifts[parts] ?? 0;
  }

  /** Finds out which part the first packet of a stream is of, by its timestamp. */
  #start(index: number, stamp: number): Progress {
    const entry = this.#entry;
    /** How far the timestamp is from the entry if it is of a part. */
    const distance = (shift: number) =>
      entry ? Math.abs(stamp + shift - entry.time) : 0;
    const distances = this.#shifts.map(distance);
    const parts = distances.indexOf(Math.min(...distances));
    const stream = { parts, next: null };
    this.#streams.set(index, stream);
    return stream;
  }

  /** Notes where `packet` is, unless a place close before it is known. */
  async #mark(packet: Pointer, time: number): Promise<void> {
    const last = this.#marks.at(-1);
    if (last && time < last.time + MARK_EVERY) return;
    const position = this.#libav.i64tof64(
      await this.#libav.AVPacket_pos(packet),
      await this.#libav.AVPacket_poshi(packet),
    );
    // A packet that is not the first one of its piece of the file tells none.
    if (position >= 0) this.#marks.push({ time, position });
  }

  /** Adds `units` to both timestamps of `packet`. */
  async #move(packet: Pointer, units: number): Promise<void> {
    const libav = this.#libav;
    for (const name of ["dts", "pts"] as const) {
      const stamp = timestampOf(
        libav,
        await libav[`AVPacket_${name}`](packet),
        await libav[`AVPacket_${name}hi`](packet),
      );
      if (stamp === null) continue;
      const [low, high] = libav.f64toi64(stamp + units);
      await libav[`AVPacket_${name}_s`](packet, low);
      await libav[`AVPacket_${name}hi_s`](packet, high);
    }
  }
}
