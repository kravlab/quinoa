// The demuxer: gives the packets of the streams of a file, read piece by piece (D25).
import { AheadReader } from "./ahead-reader.ts";
import {
  check,
  type LibAv,
  type PacketData,
  type Pointer,
  type Stream,
} from "./libav.ts";
import {
  DEVICE,
  EIO,
  forgetRefusal,
  makeReaderDevice,
} from "./reader-device.ts";
import { CONTAINER_UNITS, Timeline, timesOf } from "./timeline.ts";

/** Bytes of packets demuxed in one step: two or three pictures of a DVD. */
const STEP_BYTES = 64 * 1024;

/** As `STEP_BYTES`, of packets that are passed over. */
const PASSED_BYTES = 1024 * 1024;

/** Steps in which the first packet of a stream is looked for: 4 MB of packets. */
const MOST_PEEKED = 64;

/**
 * Seconds that a seek may end before the time asked for, which is more than what lies
 * between the keyframes of nearly all files.
 */
const MOST_BEFORE = 15;

/**
 * Bytes in a row that are read to open a file, more than any index has, and that are
 * read for the next packets. What is more is no video, or a hole in the file.
 */
const MOST_TO_OPEN = 32 * 1024 * 1024;
const MOST_TO_READ = 8 * 1024 * 1024;

/** Seconds by which the packets of a whole file may fall short of its duration. */
const SHORT_OF_END = 1;

/** What one step of demuxing gave. */
export interface Step {
  /** Nothing comes after it. */
  readonly end: boolean;
  /** The packets by the index of their stream, as pointers that the caller frees. */
  readonly packets: Readonly<Record<number, readonly Pointer[]>>;
}

/** An opened file. */
export class FileInput {
  readonly #libav: LibAv;
  readonly #reader: AheadReader;
  readonly #context: Pointer;
  readonly #packet: Pointer;
  readonly streams: readonly Stream[];
  #origin: number;
  /** Seconds; null when the file does not tell. */
  readonly duration: number | null;
  readonly #timeline: Timeline;
  /** What `peek` has read before its turn. */
  readonly #peeked: Step[] = [];
  /** FFmpeg has been refused something since the file was opened. */
  #wasRefused = false;

  /** `open` collects the parts, as that takes time. */
  private constructor(parts: {
    libav: LibAv;
    reader: AheadReader;
    context: Pointer;
    packet: Pointer;
    streams: readonly Stream[];
    origin: number;
    duration: number | null;
  }) {
    this.#libav = parts.libav;
    this.#reader = parts.reader;
    this.#context = parts.context;
    this.#packet = parts.packet;
    this.streams = parts.streams;
    this.#origin = parts.origin;
    this.duration = parts.duration;
    this.#timeline = new Timeline(parts.libav, parts.streams);
  }

  /** Opens `file` through `reader`; rejects when FFmpeg does not know its format. */
  static async open(
    libav: LibAv,
    file: File,
    reader: AheadReader,
  ): Promise<FileInput> {
    await makeReaderDevice(libav, reader, file.size);
    reader.allow(MOST_TO_OPEN);
    const [context, streams] = await libav.ff_init_demuxer_file(DEVICE);
    const packet = await libav.av_packet_alloc();
    const input = new FileInput({
      ...{ libav, reader, context, packet, streams },
      ...(await timesOf(libav, context)),
    });
    await input.#countPictures();
    return input;
  }

  /** The timestamp, in seconds, at which the timeline of Quinoa is 0. */
  get origin(): number {
    return this.#origin;
  }

  /** Has the timeline start with the first picture, where FFmpeg passes over it. */
  async #countPictures(): Promise<void> {
    const step = await this.#demux();
    this.#peeked.push(step);
    for (const { index, codec_type } of this.streams) {
      if (codec_type !== this.#libav.AVMEDIA_TYPE_VIDEO) continue;
      for (const packet of step.packets[index] ?? []) {
        const shown = await this.#timeline.shownAt(index, packet);
        this.#origin = Math.min(this.#origin, shown ?? Infinity);
      }
    }
  }

  /**
   * The index of the stream that FFmpeg takes for the picture, out of the program of the
   * stream `related` if that is in one (-1 for none); negative when it finds none.
   */
  async bestPicture(related: number): Promise<number> {
    const libav = this.#libav;
    const type = libav.AVMEDIA_TYPE_VIDEO;
    return libav.av_find_best_stream(this.#context, type, -1, related, 0, 0);
  }

  /** Has the demuxer pass over a stream that nobody needs. */
  async discard(stream: Stream): Promise<void> {
    await this.#libav.AVStream_discard_s(stream.ptr, this.#libav.AVDISCARD_ALL);
  }

  /** From now on the file is read in order. */
  goAhead(): void {
    this.#reader.goAhead();
  }

  /** Moves to the keyframe at `time` or before it, as far as the file tells. */
  async seek(time: number): Promise<void> {
    await this.#leave();
    const { AVSEEK_FLAG_BYTE } = this.#libav;
    const stamp = time + this.origin;
    const place = this.#timeline.placeBefore(stamp);
    this.#timeline.enter(place);
    const result = place
      ? await this.#seekTo(place.position, AVSEEK_FLAG_BYTE)
      : await this.#seekToTime(stamp);
    this.#throwFailure();
    await check(this.#libav, result, `The file has no place for ${time} s`);
    this.#reader.goAhead();
  }

  /** As `#seekTo`, to the keyframe at `stamp` in seconds or before it. */
  async #seekToTime(stamp: number): Promise<number> {
    const { AVSEEK_FLAG_BACKWARD } = this.#libav;
    const units = Math.round(stamp * CONTAINER_UNITS);
    const result = await this.#seekTo(units, AVSEEK_FLAG_BACKWARD);
    // Before the first keyframe there is none to go back to.
    if (result < 0) return this.#seekTo(units, 0);
    this.#peeked.push(await this.#demux());
    if (stamp - (this.#timeline.first ?? stamp) < MOST_BEFORE) return result;
    // In an AVI without an index FFmpeg knows only the places that it has read so far.
    await this.#readPast(stamp);
    this.#timeline.enter(null);
    return this.#seekTo(units, AVSEEK_FLAG_BACKWARD);
  }

  /**
   * Has FFmpeg note the places up to `stamp`, which is much faster than to decode up to
   * there. Its own search for a place would do the same, but reads the last one that it
   * knows a second time, and then counts one picture too many.
   */
  async #readPast(stamp: number): Promise<void> {
    await this.#leave();
    this.#reader.goAhead();
    for (let isBehind = false; !isBehind;) {
      const { end, packets } = await this.#take(PASSED_BYTES);
      const stamps = await Promise.all(
        Object.entries(packets).map(
          async ([index, ofStream]) =>
            (await this.#timeline.stampOf(Number(index), ofStream.at(-1)!)) ??
            Infinity,
        ),
      );
      await this.#free(packets);
      // A hole in the file gives none.
      const isPast = stamps.length > 0 && Math.min(...stamps) > stamp;
      isBehind = end || isPast;
    }
    this.#reader.holdAhead();
  }

  /**
   * Moves to the first byte, for a file in which the time of its start leads to a later
   * place. It stays where it is when its format has no such way.
   */
  async rewind(): Promise<void> {
    await this.#leave();
    this.#timeline.enter(null);
    await this.#seekTo(0, this.#libav.AVSEEK_FLAG_BYTE);
    this.#throwFailure();
    this.#reader.goAhead();
  }

  /** Forgets what was read ahead, as the next packets come from elsewhere. */
  async #leave(): Promise<void> {
    this.#reader.holdAhead();
    for (const { packets } of this.#peeked.splice(0)) await this.#free(packets);
  }

  /** Frees packets that nobody gets. */
  async #free(packets: Step["packets"]): Promise<void> {
    for (const packet of Object.values(packets).flat()) {
      await this.#libav.av_packet_free_js(packet);
    }
  }

  /** FFmpeg's seek to what `flags` say of `place`; gives its result. */
  async #seekTo(place: number, flags: number): Promise<number> {
    // Some formats without an index are searched from the start.
    await this.#allow(Infinity);
    const [low, high] = this.#libav.f64toi64(place);
    // -1 stands for the stream that FFmpeg takes by itself.
    return this.#libav.av_seek_frame(this.#context, -1, low, high, flags);
  }

  /**
   * The next packet of the stream with this index, which `read` gives later all the
   * same; null when none comes soon.
   */
  async peek(index: number): Promise<PacketData | null> {
    for (let step = 0; step < MOST_PEEKED; step += 1) {
      const { end, packets } = (this.#peeked[step] ??= await this.#demux());
      const packet = packets[index]?.[0];
      if (packet !== undefined) return this.#libav.ff_copyout_packet(packet);
      if (end) break;
    }
    return null;
  }

  /** The next packets. */
  async read(): Promise<Step> {
    return this.#peeked.shift() ?? this.#demux();
  }

  /** Demuxes the next packets. */
  async #demux(): Promise<Step> {
    const step = await this.#take(STEP_BYTES);
    for (const [index, ofStream] of Object.entries(step.packets)) {
      for (const packet of ofStream) {
        await this.#timeline.correct(Number(index), packet);
      }
    }
    if (!this.#reader.hasRefused || this.duration === null) return step;
    // What follows is no video, and looking through all of it takes long.
    const last = this.origin + this.duration - SHORT_OF_END;
    return { ...step, end: this.#timeline.reached >= last };
  }

  /** Lets FFmpeg read on, at most `limit` bytes in a row. */
  async #allow(limit: number): Promise<void> {
    if (this.#reader.hasRefused) {
      this.#wasRefused = true;
      await forgetRefusal(this.#libav);
    }
    this.#reader.allow(limit);
  }

  /** The next packets, about `limit` bytes, with the timestamps of the file. */
  async #take(limit: number): Promise<Step> {
    const libav = this.#libav;
    await this.#allow(MOST_TO_READ);
    const [result, packets] = await libav.ff_read_frame_multi(
      this.#context,
      this.#packet,
      { limit, copyoutPacket: "ptr" },
    );
    // Some demuxers take bytes that cannot be read for the end of the file.
    this.#throwFailure();
    // The packets so far are of use already, and the next step goes on from here.
    if (this.#reader.hasRefused) return { end: false, packets };
    // FFmpeg goes on telling of a read that failed, also when it gets to the end.
    const end =
      result === libav.AVERROR_EOF || (this.#wasRefused && result === -EIO);
    // The limit was reached.
    const isFull = result === -libav.EAGAIN;
    if (!end && !isFull) await check(libav, result, "Demuxing failed");
    return { end, packets };
  }

  /** Throws why the file could not be read, if that has happened. */
  #throwFailure(): void {
    if (this.#reader.failure) throw this.#reader.failure.cause;
  }
}
