// FFmpeg's muxer for one track: turns encoded chunks into fragments for a SourceBuffer.
import { TIMESTAMP_SHIFT } from "./conversion-messages.ts";
import { joinedBytes } from "./joined-bytes.ts";
import { check, type LibAv, type PacketData, type Pointer } from "./libav.ts";
import {
  codecContextOf,
  type CopiedStream,
  type EncodedStream,
  type MuxedStream,
} from "./muxed-stream.ts";

/** Length of a fragment; the first is shorter, so that playback starts early. */
export const FRAGMENT_SECONDS = 0.5;
export const FIRST_FRAGMENT_SECONDS = 0.2;

/** Units of the timestamps of a picture by the second; those of sound are samples. */
const PICTURE_UNITS = 30_000;

/** A time this little below a whole unit is that unit: WebCodecs rounds to 1 µs. */
const UNIT_TOLERANCE = 0.1;

/** An encoded picture or piece of sound. Times are in seconds from the start. */
export interface Chunk {
  readonly data: Uint8Array<ArrayBuffer>;
  readonly isKey: boolean;
  /** When it is shown or heard. */
  readonly time: number;
  /** When it is decoded, if that is not in the order of `time`. */
  readonly decodeTime?: number;
  /** How long it lasts when no chunk follows; else it lasts until the next one. */
  readonly length: number;
}

/**
 * Gets the bytes of a fragment, the time that its track then reaches to, and the times
 * of the keyframes in it; besides, where it is to be put if its bytes do not tell.
 */
export type OnFragment = (
  bytes: Uint8Array<ArrayBuffer>,
  to: number,
  keyframes: readonly number[],
  start?: number,
) => void;

/** Makes the fragments of one track from one starting point on. */
export interface TrackWriter {
  /** Takes the next chunk, in the order of decoding. */
  add(chunk: Chunk): Promise<void>;
  /** Hands out everything, as no chunk follows. */
  finish(): Promise<void>;
  /** Frees what is held; what is not handed out is lost. */
  close(): Promise<void>;
}

/** The options by which a fragment ends on request and keeps the times of its chunks. */
const MUXER_OPTIONS = {
  mp4: {
    movflags: "frag_custom+empty_moov+default_base_moof+frag_discont",
    use_editlist: "0",
    avoid_negative_ts: "disabled",
  },
  webm: {
    live: "1",
    // Longer than any fragment.
    cluster_time_limit: "60000",
    avoid_negative_ts: "disabled",
  },
} as const;

/** The codecs whose header in MP4 is made from the first packets. */
const HEADER_IN_PACKETS: readonly string[] = ["ac3", "eac3"];

/** The options of the muxer for `stream`. */
function optionsFor({ codec, container }: MuxedStream): Record<string, string> {
  const options = MUXER_OPTIONS[container];
  if (!HEADER_IN_PACKETS.includes(codec) || !("movflags" in options)) {
    return options;
  }
  return { ...options, movflags: `${options.movflags}+delay_moov` };
}

/** Where the bytes of each open muxer go, by the name of its device. */
const sinks = new Map<string, Uint8Array[]>();

/** Makes the names of the devices differ. */
let muxerCount = 0;

/** When `chunk` is decoded. */
const decodeTimeOf = ({ decodeTime, time }: Chunk) => decodeTime ?? time;

/** The muxer of one track from one starting point on. */
export class FragmentWriter implements TrackWriter {
  readonly #libav: LibAv;
  readonly #device: string;
  readonly #context: Pointer;
  readonly #io: Pointer;
  readonly #packet: Pointer;
  readonly #units: number;
  readonly #onFragment: OnFragment;
  /** Waits for the next chunk, which tells how long it lasts. */
  #held: Chunk | null = null;
  /** Where the fragment that is being gathered starts; null before its first chunk. */
  #start: number | null = null;
  #length = FIRST_FRAGMENT_SECONDS;
  #keyframes: number[] = [];
  /** The last time of decoding in units, which the muxer wants to grow. */
  #lastDecoded = -Infinity;
  /** The end of what is shown or heard last. */
  #end = -Infinity;

  /** `open` collects the parts, as that takes time. */
  private constructor(parts: {
    libav: LibAv;
    device: string;
    context: Pointer;
    io: Pointer;
    packet: Pointer;
    units: number;
    onFragment: OnFragment;
  }) {
    this.#libav = parts.libav;
    this.#device = parts.device;
    this.#context = parts.context;
    this.#io = parts.io;
    this.#packet = parts.packet;
    this.#units = parts.units;
    this.#onFragment = parts.onFragment;
  }

  /**
   * Opens a muxer. `onFragment` gets the bytes of each piece, the first of which
   * describes the stream.
   */
  static async open(
    libav: LibAv,
    stream: EncodedStream | CopiedStream,
    from: number,
    onFragment: OnFragment,
  ): Promise<FragmentWriter> {
    // The bytes are only borrowed.
    libav.onwrite = (device, _, bytes) => {
      sinks.get(device)?.push(bytes.slice());
    };
    const units = stream.sampleRate ?? PICTURE_UNITS;
    const isCopied = "parameters" in stream;
    const description = isCopied
      ? stream.parameters
      : await codecContextOf(libav, stream);
    muxerCount += 1;
    const device = `output-${muxerCount}`;
    await libav.mkstreamwriterdev(device);
    sinks.set(device, []);
    const [context, , io] = await libav.ff_init_muxer(
      {
        format_name: stream.container,
        filename: device,
        open: true,
        codecpars: isCopied,
      },
      [[description, 1, units]],
    );
    if (!isCopied) await libav.avcodec_free_context_js(description);
    const packet = await libav.av_packet_alloc();
    for (const [name, value] of Object.entries(optionsFor(stream))) {
      await libav.av_opt_set(
        context,
        name,
        value,
        libav.AV_OPT_SEARCH_CHILDREN,
      );
    }
    const written = await libav.avformat_write_header(context, 0);
    await check(libav, written, `The ${stream.codec} muxer refused`);
    const parts = { libav, device, context, io, packet, units, onFragment };
    const writer = new FragmentWriter(parts);
    await writer.#handOut(from);
    return writer;
  }

  /** Takes the next chunk, in the order of decoding. */
  async add(chunk: Chunk): Promise<void> {
    // A chunk lasts until the next one, whatever its own length says: a rounded one
    // would leave a hole, at which playback stops.
    if (this.#held) await this.#write(this.#held, decodeTimeOf(chunk));
    this.#held = chunk;
  }

  /** Hands out everything, as no chunk follows. */
  async finish(): Promise<void> {
    const last = this.#held;
    this.#held = null;
    if (!last) return;
    await this.#write(last, decodeTimeOf(last) + last.length);
    if (this.#start !== null) await this.#endFragment(this.#end);
  }

  /** Writes a chunk, the next one after which is decoded at `next`. */
  async #write(chunk: Chunk, next: number): Promise<void> {
    const libav = this.#libav;
    const decodeTime = decodeTimeOf(chunk);
    this.#start ??= decodeTime;
    this.#end = Math.max(this.#end, chunk.time + chunk.length);
    if (chunk.isKey) this.#keyframes.push(chunk.time);
    // The muxer drops a chunk that is decoded no later than the one before.
    const start = Math.max(this.#unitsOf(decodeTime), this.#lastDecoded + 1);
    this.#lastDecoded = start;
    const [dts, dtshi] = libav.f64toi64(start);
    // The muxer refuses a picture that is shown before it is decoded.
    const shown = Math.max(start, this.#unitsOf(chunk.time));
    const [pts, ptshi] = libav.f64toi64(shown);
    const packet: PacketData = {
      data: chunk.data,
      ...{ pts, ptshi, dts, dtshi },
      duration: Math.max(1, this.#unitsOf(next) - start),
      durationhi: 0,
      flags: chunk.isKey ? libav.AV_PKT_FLAG_KEY : 0,
      stream_index: 0,
      time_base_num: 1,
      time_base_den: this.#units,
    };
    await libav.ff_write_multi(this.#context, this.#packet, [packet], false);
    if (next - this.#start >= this.#length) await this.#endFragment(next);
  }

  /**
   * A time in the units of the muxer. Rounded down, so that a picture never starts
   * after the position that it is asked for.
   */
  #unitsOf(time: number): number {
    return Math.floor((time + TIMESTAMP_SHIFT) * this.#units + UNIT_TOLERANCE);
  }

  /** Has the muxer write the fragment that it gathers, which ends at `end`. */
  async #endFragment(end: number): Promise<void> {
    await this.#libav.av_write_frame(this.#context, 0);
    await this.#handOut(end);
    this.#start = null;
    this.#length = FRAGMENT_SECONDS;
  }

  /** Gives away what the muxer has written. */
  async #handOut(to: number): Promise<void> {
    await this.#libav.avio_flush(this.#io);
    const pieces = sinks.get(this.#device)?.splice(0) ?? [];
    if (pieces.length === 0) return;
    this.#onFragment(joinedBytes(pieces), to, this.#keyframes.splice(0));
  }

  /** Frees the muxer; what it has not handed out is lost. */
  async close(): Promise<void> {
    await this.#libav.ff_free_muxer(this.#context, this.#io);
    await this.#libav.av_packet_free_js(this.#packet);
    await this.#libav.unlink(this.#device);
    sinks.delete(this.#device);
  }
}
