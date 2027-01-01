// THROWAWAY PROTOTYPE. One track on its way out: a WebCodecs encoder, and
// FFmpeg's muxer that turns its chunks into fragments for a SourceBuffer.
import { streamHeader } from "./stream-headers.js";

/** The muxer's clock: 32 bits of it last for 19 hours. */
const TICKS = 30_000;

/** Length of a fragment; the first is shorter, so that playback starts early. */
const FRAGMENT_SECONDS = 0.5;
const FIRST_FRAGMENT_SECONDS = 0.2;

const AV_OPT_SEARCH_CHILDREN = 1;
const AV_PKT_FLAG_KEY = 1;
const STEREO = 3;

/** Makes the device names of the muxers unique. */
let muxerCount = 0;

/**
 * Encodes and muxes one track. Chunks arrive between two steps of the caller;
 * they wait in a list until `mux`, as FFmpeg may be in the middle of a read.
 */
export class TrackOutput {
  /**
   * @param libav the libav.js instance
   * @param choice what `chooseVideo` or `chooseAudio` gave
   * @param track `kind` of the track, and the `aspect` of a pixel as a fraction
   * @param onSegment gets the bytes of each piece and the time it reaches to
   */
  constructor(libav, choice, track, onSegment) {
    this.libav = libav;
    this.choice = choice;
    this.track = track;
    this.onSegment = onSegment;
    /** Seconds up to which the track was handed out. */
    this.writtenTo = undefined;
    this.chunks = [];
    this.written = [];
    this.held = undefined;
    this.fragmentStart = undefined;
    this.fragmentLength = FIRST_FRAGMENT_SECONDS;
    const Encoder = track.kind === "video" ? VideoEncoder : AudioEncoder;
    this.encoder = new Encoder({
      output: (chunk, metadata) => {
        this.decoderConfig ??= metadata?.decoderConfig;
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        this.chunks.push({
          data,
          key: chunk.type === "key",
          start: chunk.timestamp / 1e6,
          length: (chunk.duration ?? 0) / 1e6,
        });
      },
      error: (error) => {
        this.error = error;
      },
    });
    this.encoder.configure(choice.config);
  }

  /** Hands `input` to the encoder, and closes it. */
  encode(input, options) {
    if (this.error) throw this.error;
    this.encoder.encode(input, options);
    input.close();
  }

  /** Waits until at most `limit` inputs wait in the encoder. */
  async room(limit) {
    while (this.encoder.encodeQueueSize > limit) {
      if (this.error) throw this.error;
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 50);
        this.encoder.addEventListener(
          "dequeue",
          () => {
            clearTimeout(timer);
            resolve();
          },
          { once: true },
        );
      });
    }
  }

  /** Has the encoder give out everything that it holds. */
  async flush() {
    await this.encoder.flush();
    if (this.error) throw this.error;
  }

  /** Muxes the chunks that arrived; `last` also writes what is held back. */
  async mux({ last = false } = {}) {
    if (this.error) throw this.error;
    for (const chunk of this.chunks.splice(0)) {
      if (!this.context) await this.#openMuxer(chunk);
      // A chunk lasts until the next one, whatever its own duration says: a
      // rounded one would leave a hole, at which playback stops.
      if (this.held) {
        this.held.length = chunk.start - this.held.start;
        await this.#write(this.held);
      }
      this.held = chunk;
    }
    if (last && this.held) {
      await this.#write(this.held);
      this.held = undefined;
      await this.#endFragment();
    }
  }

  async #write(chunk) {
    const { libav } = this;
    this.fragmentStart ??= chunk.start;
    const ticks = Math.round(chunk.start * TICKS);
    await libav.ff_write_multi(
      this.context,
      this.packet,
      [
        {
          data: chunk.data,
          pts: ticks,
          ptshi: 0,
          dts: ticks,
          dtshi: 0,
          duration: Math.round((chunk.start + chunk.length) * TICKS) - ticks,
          durationhi: 0,
          flags: chunk.key ? AV_PKT_FLAG_KEY : 0,
          stream_index: 0,
          time_base_num: 1,
          time_base_den: TICKS,
        },
      ],
      false,
    );
    this.writtenTo = chunk.start + chunk.length;
    if (this.writtenTo - this.fragmentStart >= this.fragmentLength) {
      await this.#endFragment();
    }
  }

  /** Has the muxer write the fragment that it gathers, and hands it out. */
  async #endFragment() {
    await this.libav.av_write_frame(this.context, 0);
    await this.#handOut();
    this.fragmentStart = undefined;
    this.fragmentLength = FRAGMENT_SECONDS;
  }

  async #handOut() {
    await this.libav.avio_flush(this.io);
    const pieces = this.written.splice(0);
    if (pieces.length === 0) return;
    const bytes = new Uint8Array(
      pieces.reduce((sum, piece) => sum + piece.length, 0),
    );
    let at = 0;
    for (const piece of pieces) {
      bytes.set(piece, at);
      at += piece.length;
    }
    this.onSegment(bytes, this.writtenTo);
  }

  /** Opens the muxer with what the encoder said of its stream. */
  async #openMuxer(firstChunk) {
    const { libav, choice, track } = this;
    const config = this.decoderConfig;
    const extradata = streamHeader(choice.libav, config, firstChunk.data);

    const codec = await libav.avcodec_alloc_context3(0);
    const descriptor = await libav.avcodec_descriptor_get_by_name(choice.libav);
    await libav.AVCodecContext_codec_id_s(
      codec,
      await libav.AVCodecDescriptor_id(descriptor),
    );
    if (track.kind === "video") {
      await libav.AVCodecContext_codec_type_s(codec, libav.AVMEDIA_TYPE_VIDEO);
      await libav.AVCodecContext_width_s(codec, choice.config.width);
      await libav.AVCodecContext_height_s(codec, choice.config.height);
      await libav.AVCodecContext_pix_fmt_s(codec, libav.AV_PIX_FMT_YUV420P);
      await libav.AVCodecContext_sample_aspect_ratio_s(codec, ...track.aspect);
    } else {
      await libav.AVCodecContext_codec_type_s(codec, libav.AVMEDIA_TYPE_AUDIO);
      await libav.AVCodecContext_sample_rate_s(codec, config.sampleRate);
      await libav.AVCodecContext_channel_layout_s(codec, STEREO);
      await libav.AVCodecContext_frame_size_s(
        codec,
        choice.libav === "aac" ? 1024 : 960,
      );
    }
    if (extradata) {
      // FFmpeg asks for zeros behind it, and frees it with the context.
      const padded = new Uint8Array(extradata.length + 64);
      padded.set(extradata);
      const pointer = await libav.malloc(padded.length);
      await libav.copyin_u8(pointer, padded);
      await libav.AVCodecContext_extradata_s(codec, pointer);
      await libav.AVCodecContext_extradata_size_s(codec, extradata.length);
    }

    this.device = `${track.kind}-${++muxerCount}`;
    await libav.mkstreamwriterdev(this.device);
    sinks.set(this.device, this.written);
    const [context, , io] = await libav.ff_init_muxer(
      { format_name: choice.container, filename: this.device, open: true },
      [[codec, 1, TICKS]],
    );
    await libav.avcodec_free_context_js(codec);
    this.context = context;
    this.io = io;
    this.packet = await libav.av_packet_alloc();
    // A fragment ends on request, and keeps the times of its chunks: without the
    // last two options the first one would be moved to zero.
    const options =
      choice.container === "mp4"
        ? {
            movflags: "frag_custom+empty_moov+default_base_moof+frag_discont",
            use_editlist: "0",
            avoid_negative_ts: "disabled",
          }
        : {
            live: "1",
            cluster_time_limit: "60000",
            avoid_negative_ts: "disabled",
          };
    for (const [name, value] of Object.entries(options)) {
      await libav.av_opt_set(context, name, value, AV_OPT_SEARCH_CHILDREN);
    }
    const result = await libav.avformat_write_header(context, 0);
    if (result < 0) {
      throw new Error(
        `The ${track.kind} muxer refused: ${await libav.ff_error(result)}`,
      );
    }
    await this.#handOut();
  }

  /** Frees the encoder and the muxer. */
  async close() {
    if (this.encoder.state !== "closed") this.encoder.close();
    if (!this.context) return;
    await this.libav.ff_free_muxer(this.context, this.io);
    await this.libav.av_packet_free_js(this.packet);
    await this.libav.unlink(this.device);
    sinks.delete(this.device);
    this.context = undefined;
  }
}

/** Where the bytes of each open muxer go, by the name of its device. */
const sinks = new Map();

/** The `onwrite` of libav.js: the bytes are only borrowed, so it copies them. */
export function collectWrite(device, _position, bytes) {
  sinks.get(device)?.push(bytes.slice());
}
