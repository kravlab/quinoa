// How FFmpeg's muxers are told of the stream that they get.
import type { Fraction, LibAv, Pointer } from "./libav.ts";
import { STEREO } from "./sound-decoder.ts";

/** Bytes of zeros that FFmpeg asks for behind a stream header. */
const HEADER_PADDING = 64;

/** Samples in a frame, which the header of a fragment tells. */
const FRAME_SIZES: Readonly<Record<string, number>> = { aac: 1024, opus: 960 };

/** What a muxer must know of the chunks. */
export interface MuxedStream {
  /** FFmpeg's names of the codec and of the container. */
  readonly codec: string;
  readonly container: "mp4" | "webm";
  /** Of sound: the samples a second. */
  readonly sampleRate?: number;
}

/** A stream that an encoder of the browser makes. */
export interface EncodedStream extends MuxedStream {
  readonly header: Uint8Array | null;
  /** Of a picture: its size in pixels, and the shape of one. */
  readonly picture?: {
    readonly width: number;
    readonly height: number;
    readonly pixel: Fraction;
  };
}

/** A stream of the file itself. */
export interface CopiedStream extends MuxedStream {
  /** FFmpeg's AVCodecParameters of it. */
  readonly parameters: Pointer;
}

/** A stream of the file whose frames need no muxer. */
export interface Mp3Stream {
  readonly codec: "mp3";
  readonly container: "mpeg";
  readonly sampleRate: number;
  /** The header of its first frame. */
  readonly header: Uint8Array;
}

/** Puts a stream header where FFmpeg can have it, which is to free it. */
export async function headerInside(
  libav: LibAv,
  header: Uint8Array,
): Promise<Pointer> {
  const padded = new Uint8Array(header.length + HEADER_PADDING);
  padded.set(header);
  const at = await libav.malloc(padded.length);
  await libav.copyin_u8(at, padded);
  return at;
}

/** Makes an AVCodecContext that describes `stream`, which the caller frees. */
export async function codecContextOf(
  libav: LibAv,
  { codec, header, picture, sampleRate }: EncodedStream,
): Promise<Pointer> {
  const context = await libav.avcodec_alloc_context3(0);
  const descriptor = await libav.avcodec_descriptor_get_by_name(codec);
  const id = await libav.AVCodecDescriptor_id(descriptor);
  await libav.AVCodecContext_codec_id_s(context, id);
  if (picture) {
    const { width, height, pixel } = picture;
    await libav.AVCodecContext_codec_type_s(context, libav.AVMEDIA_TYPE_VIDEO);
    await libav.AVCodecContext_width_s(context, width);
    await libav.AVCodecContext_height_s(context, height);
    await libav.AVCodecContext_pix_fmt_s(context, libav.AV_PIX_FMT_YUV420P);
    await libav.AVCodecContext_sample_aspect_ratio_s(context, ...pixel);
  }
  if (sampleRate !== undefined) {
    await libav.AVCodecContext_codec_type_s(context, libav.AVMEDIA_TYPE_AUDIO);
    await libav.AVCodecContext_sample_rate_s(context, sampleRate);
    await libav.AVCodecContext_channel_layout_s(context, STEREO);
    await libav.AVCodecContext_frame_size_s(context, FRAME_SIZES[codec] ?? 0);
  }
  if (header) {
    const at = await headerInside(libav, header);
    await libav.AVCodecContext_extradata_s(context, at);
    await libav.AVCodecContext_extradata_size_s(context, header.length);
  }
  return context;
}
