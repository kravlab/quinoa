// FFmpeg's decoder of one stream. Frames stay inside WASM, as copying them out and in
// again took too long on a phone.
import type { LibAv, Pointer, Stream } from "./libav.ts";

/** Decodes the packets of one stream to frames. */
export class StreamDecoder {
  readonly #libav: LibAv;
  readonly #context: Pointer;
  readonly #packet: Pointer;
  /** A frame that filters may use as their own between two calls. */
  readonly frame: Pointer;
  /** Seconds for a unit of the timestamps of the packets. */
  readonly #unit: number;
  readonly #origin: number;

  /** `open` collects the parts, as that takes time. */
  private constructor(parts: {
    libav: LibAv;
    context: Pointer;
    packet: Pointer;
    frame: Pointer;
    unit: number;
    origin: number;
  }) {
    this.#libav = parts.libav;
    this.#context = parts.context;
    this.#packet = parts.packet;
    this.frame = parts.frame;
    this.#unit = parts.unit;
    this.#origin = parts.origin;
  }

  /** Whether the build has a decoder for `stream`. */
  static async canDecode(libav: LibAv, stream: Stream): Promise<boolean> {
    return (await libav.avcodec_find_decoder(stream.codec_id)) !== 0;
  }

  /** Opens the decoder of `stream`; its times count from `origin`. */
  static async open(
    libav: LibAv,
    stream: Stream,
    origin: number,
  ): Promise<StreamDecoder> {
    const [, context, packet, frame] = await libav.ff_init_decoder(
      stream.codec_id,
      {
        codecpar: stream.codecpar,
        // Without it libav.js leaves the frames with no unit of their timestamps.
        time_base: [stream.time_base_num, stream.time_base_den],
      },
    );
    const unit = stream.time_base_num / stream.time_base_den;
    return new StreamDecoder({ libav, context, packet, frame, unit, origin });
  }

  /**
   * Decodes `packets`, and frees them. Damaged ones are passed over: after a seek
   * the first packet of a sound may be the tail of a cut one. `end` also gives what
   * the decoder still holds.
   */
  async decode(packets: readonly Pointer[], end: boolean): Promise<Pointer[]> {
    const frames: Pointer[] = [];
    // One by one, as an error takes the frames of its whole call with it.
    for (const packet of packets) {
      frames.push(...(await this.#decodeOrNothing([packet], false)));
    }
    if (end) frames.push(...(await this.#decodeOrNothing([], true)));
    return frames;
  }

  /** The frames of one call, and none when the decoder gives up on it. */
  async #decodeOrNothing(
    packets: readonly Pointer[],
    fin: boolean,
  ): Promise<Pointer[]> {
    try {
      return await this.#libav.ff_decode_multi(
        this.#context,
        this.#packet,
        this.frame,
        packets,
        { fin, ignoreErrors: true, copyoutFrame: "ptr" },
      );
    } catch (error) {
      // WASM itself is broken then, and not only the packet.
      if (error instanceof WebAssembly.RuntimeError) throw error;
      return [];
    }
  }

  /** Forgets what the decoder holds, before packets of another place come. */
  async reset(): Promise<void> {
    await this.#libav.avcodec_flush_buffers(this.#context);
  }

  /** As `timeOf`, of a packet that is not decoded yet. */
  async timeOfPacket(packet: Pointer): Promise<number | null> {
    const libav = this.#libav;
    const stamp = libav.i64tof64(
      await libav.AVPacket_pts(packet),
      await libav.AVPacket_ptshi(packet),
    );
    return stamp === libav.AV_NOPTS_VALUE
      ? null
      : stamp * this.#unit - this.#origin;
  }

  /** Seconds at which the frame starts; null when the file does not tell. */
  async timeOf(frame: Pointer): Promise<number | null> {
    const libav = this.#libav;
    const stamp = libav.i64tof64(
      await libav.AVFrame_best_effort_timestamp(frame),
      await libav.AVFrame_best_effort_timestamphi(frame),
    );
    const numerator = await libav.AVFrame_time_base_num(frame);
    const denominator = await libav.AVFrame_time_base_den(frame);
    if (stamp === libav.AV_NOPTS_VALUE || denominator === 0) return null;
    return (stamp * numerator) / denominator - this.#origin;
  }

  /** The picture rate that the codec names; NaN when it names none. */
  async namedRate(): Promise<number> {
    const numerator = await this.#libav.AVCodecContext_framerate_num(
      this.#context,
    );
    return (
      numerator /
      (await this.#libav.AVCodecContext_framerate_den(this.#context))
    );
  }
}
