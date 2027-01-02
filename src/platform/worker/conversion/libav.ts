// The part of libav.js, FFmpeg as WASM, that Conversion uses, with its types. The
// built files declare none (ADR 0005).

/** The address of something in the memory of WASM; 0 for nothing. */
export type Pointer = number;

/** A fraction as FFmpeg has them, such as the unit of its timestamps in seconds. */
export type Fraction = readonly [numerator: number, denominator: number];

/** What `ff_init_demuxer_file` tells of a stream. */
export interface Stream {
  readonly ptr: Pointer;
  readonly index: number;
  readonly codecpar: Pointer;
  readonly codec_type: number;
  readonly codec_id: number;
  readonly time_base_num: number;
  readonly time_base_den: number;
  readonly metadata?: Readonly<Record<string, string>>;
}

/** A packet outside WASM, as `ff_write_multi` takes it too. */
export interface PacketData {
  readonly data: Uint8Array<ArrayBuffer>;
  readonly pts: number;
  readonly ptshi: number;
  readonly dts: number;
  readonly dtshi: number;
  readonly duration: number;
  readonly durationhi: number;
  readonly flags: number;
  readonly stream_index: number;
  readonly time_base_num: number;
  readonly time_base_den: number;
}

/** What the demuxer knows of the codec of a stream. */
export interface CodecParameters {
  readonly width: number;
  readonly height: number;
  readonly sample_rate: number;
  /** What the codec needs up front; null when it is in the packets, or nowhere. */
  readonly extradata: Uint8Array<ArrayBuffer> | null;
}

/** Filtered sound outside WASM; `data` is interleaved. */
export interface SoundData {
  readonly data: Float32Array<ArrayBuffer>;
  readonly pts: number;
  readonly ptshi: number;
}

/** The numbers that describe one end of a filter graph. */
export type FilterEnd = Readonly<Record<string, number | string | Fraction>>;

/** The functions that read a number of a structure at an address. */
type Getters = Readonly<
  Record<
    | "AVCodecContext_framerate_den"
    | "AVCodecContext_framerate_num"
    | "AVCodecDescriptor_id"
    | "AVCodecParameters_ch_layout_nb_channels"
    | "AVFormatContext_duration"
    | "AVFormatContext_durationhi"
    | "AVFormatContext_start_time"
    | "AVFormatContext_start_timehi"
    | "AVFrame_best_effort_timestamp"
    | "AVFrame_best_effort_timestamphi"
    | "AVFrame_channel_layout"
    | "AVFrame_channels"
    | "AVFrame_flags"
    | "AVFrame_format"
    | "AVFrame_height"
    | "AVFrame_nb_samples"
    | "AVFrame_pts"
    | "AVFrame_ptshi"
    | "AVFrame_sample_aspect_ratio_den"
    | "AVFrame_sample_aspect_ratio_num"
    | "AVFrame_sample_rate"
    | "AVFrame_time_base_den"
    | "AVFrame_time_base_num"
    | "AVFrame_width"
    | "AVPacket_dts"
    | "AVPacket_dtshi"
    | "AVPacket_duration"
    | "AVPacket_pos"
    | "AVPacket_poshi"
    | "AVPacket_pts"
    | "AVPacket_ptshi"
    | "AVPixFmtDescriptor_log2_chroma_h",
    (at: Pointer) => Promise<number>
  >
>;

/** The functions that write a number, or the two of a fraction. */
type Setters = Readonly<
  Record<
    | "AVCodecContext_channel_layout_s"
    | "AVCodecContext_codec_id_s"
    | "AVCodecContext_codec_type_s"
    | "AVCodecContext_extradata_s"
    | "AVCodecContext_extradata_size_s"
    | "AVCodecContext_frame_size_s"
    | "AVCodecContext_height_s"
    | "AVCodecContext_pix_fmt_s"
    | "AVCodecContext_sample_rate_s"
    | "AVCodecContext_width_s"
    | "AVCodecParameters_extradata_s"
    | "AVCodecParameters_extradata_size_s"
    | "AVFrame_flags_s"
    | "AVFrame_format_s"
    | "AVFrame_height_s"
    | "AVFrame_pts_s"
    | "AVFrame_ptshi_s"
    | "AVFrame_width_s"
    | "AVPacket_dts_s"
    | "AVPacket_dtshi_s"
    | "AVPacket_pts_s"
    | "AVPacket_ptshi_s"
    | "AVStream_discard_s",
    (at: Pointer, value: number) => Promise<void>
  > &
    Record<
      "AVCodecContext_sample_aspect_ratio_s" | "AVFrame_time_base_s",
      (at: Pointer, numerator: number, denominator: number) => Promise<void>
    >
>;

/** One libav.js. The names are those of FFmpeg, and `ff_` ones those of libav.js. */
export interface LibAv extends Getters, Setters {
  readonly HEAPU8: Uint8Array<ArrayBuffer>;
  readonly AVERROR_EOF: number;
  readonly AVMEDIA_TYPE_AUDIO: number;
  readonly AVMEDIA_TYPE_VIDEO: number;
  readonly AVSEEK_FLAG_BACKWARD: number;
  readonly AVSEEK_FLAG_BYTE: number;
  readonly AV_LOG_FATAL: number;
  readonly AV_NOPTS_VALUE: number;
  readonly AV_OPT_SEARCH_CHILDREN: number;
  readonly AV_PIX_FMT_YUV420P: number;
  readonly AV_PKT_FLAG_KEY: number;
  readonly AV_SAMPLE_FMT_FLT: number;
  readonly AVDISCARD_ALL: number;
  readonly EAGAIN: number;

  /** Called for a piece of a file, which `ff_block_reader_dev_send` answers. */
  onblockread: (device: string, position: number, length: number) => void;
  /** Called with written bytes, which are only borrowed. */
  onwrite: (device: string, position: number, bytes: Uint8Array) => void;

  i64tof64(low: number, high: number): number;
  f64toi64(value: number): [low: number, high: number];

  AVFrame_data_a(frame: Pointer, plane: number): Promise<Pointer>;
  AVFrame_linesize_a(frame: Pointer, plane: number): Promise<number>;
  av_find_best_stream(
    context: Pointer,
    type: number,
    wanted: number,
    related: number,
    decoder: Pointer,
    flags: number,
  ): Promise<number>;
  av_frame_alloc(): Promise<Pointer>;
  av_frame_free_js(frame: Pointer): Promise<void>;
  av_frame_get_buffer(frame: Pointer, align: number): Promise<number>;
  av_log_set_level(level: number): Promise<void>;
  av_opt_set(
    at: Pointer,
    name: string,
    value: string,
    flags: number,
  ): Promise<number>;
  av_packet_alloc(): Promise<Pointer>;
  av_packet_free_js(packet: Pointer): Promise<void>;
  av_pix_fmt_desc_get(format: number): Promise<Pointer>;
  av_seek_frame(
    context: Pointer,
    stream: number,
    low: number,
    high: number,
    flags: number,
  ): Promise<number>;
  av_write_frame(context: Pointer, packet: Pointer): Promise<number>;
  avcodec_alloc_context3(codec: Pointer): Promise<Pointer>;
  avcodec_descriptor_get_by_name(name: string): Promise<Pointer>;
  avcodec_find_decoder(id: number): Promise<Pointer>;
  avcodec_flush_buffers(context: Pointer): Promise<void>;
  avcodec_free_context_js(context: Pointer): Promise<void>;
  avcodec_get_name(id: number): Promise<string>;
  avcodec_parameters_alloc(): Promise<Pointer>;
  avcodec_parameters_copy(to: Pointer, from: Pointer): Promise<number>;
  avfilter_graph_free_js(graph: Pointer): Promise<void>;
  avformat_write_header(context: Pointer, options: Pointer): Promise<number>;
  avio_flush(io: Pointer): Promise<void>;
  copyin_u8(at: Pointer, bytes: Uint8Array): Promise<void>;
  malloc(length: number): Promise<Pointer>;
  mkblockreaderdev(device: string, size: number): Promise<void>;
  mkstreamwriterdev(device: string): Promise<void>;
  unlink(device: string): Promise<void>;

  ff_block_reader_dev_send(
    device: string,
    position: number,
    bytes: Uint8Array | null,
    failure?: { error?: unknown; errorCode?: number },
  ): Promise<void>;
  ff_copyout_codecpar(parameters: Pointer): Promise<CodecParameters>;
  ff_copyout_packet(packet: Pointer): Promise<PacketData>;
  ff_decode_multi(
    context: Pointer,
    packet: Pointer,
    frame: Pointer,
    packets: readonly Pointer[],
    options: { fin: boolean; ignoreErrors: boolean; copyoutFrame: "ptr" },
  ): Promise<Pointer[]>;
  ff_error(code: number): Promise<string>;
  ff_filter_multi(
    source: Pointer,
    sink: Pointer,
    frame: Pointer,
    frames: readonly Pointer[],
    options: { fin: boolean; copyoutFrame: "ptr" },
  ): Promise<Pointer[]>;
  ff_filter_multi(
    source: Pointer,
    sink: Pointer,
    frame: Pointer,
    frames: readonly Pointer[],
    options: { fin: boolean },
  ): Promise<SoundData[]>;
  ff_free_muxer(context: Pointer, io: Pointer): Promise<void>;
  ff_init_decoder(
    codec: number,
    options: { codecpar: Pointer; time_base: Fraction },
  ): Promise<
    [codec: Pointer, context: Pointer, packet: Pointer, frame: Pointer]
  >;
  ff_init_demuxer_file(
    device: string,
  ): Promise<[context: Pointer, streams: Stream[]]>;
  ff_init_filter_graph(
    description: string,
    input: FilterEnd,
    output: FilterEnd,
  ): Promise<[graph: Pointer, source: Pointer, sink: Pointer]>;
  /** With `codecpars` each `codec` is an AVCodecParameters, else an AVCodecContext. */
  ff_init_muxer(
    options: {
      format_name: string;
      filename: string;
      open: true;
      codecpars: boolean;
    },
    streams: readonly [
      codec: Pointer,
      numerator: number,
      denominator: number,
    ][],
  ): Promise<[context: Pointer, format: Pointer, io: Pointer]>;
  ff_read_frame_multi(
    context: Pointer,
    packet: Pointer,
    options: { limit: number; copyoutPacket: "ptr" },
  ): Promise<[result: number, packets: Record<number, Pointer[]>]>;
  ff_write_multi(
    context: Pointer,
    packet: Pointer,
    packets: readonly PacketData[],
    interleave: false,
  ): Promise<void>;
}

/**
 * A 64-bit timestamp of FFmpeg, which comes in two halves, in the units it was told in;
 * null for AV_NOPTS_VALUE, which is no time at all and must not be computed with.
 */
export function timestampOf(
  libav: Pick<LibAv, "i64tof64" | "AV_NOPTS_VALUE">,
  low: number,
  high: number,
): number | null {
  const stamp = libav.i64tof64(low, high);
  return stamp === libav.AV_NOPTS_VALUE ? null : stamp;
}

/** Throws `what` with the reason when `result` is an error of FFmpeg. */
export async function check(
  libav: LibAv,
  result: number,
  what: string,
): Promise<void> {
  if (result < 0) throw new Error(`${what}: ${await libav.ff_error(result)}`);
}
