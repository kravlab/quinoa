// Decoded pictures on their way between the memory of one libav.js, that of another
// Worker's, and WebCodecs.
import type { LibAv, Pointer } from "./libav.ts";

/** The most planes that a format has. */
const MAX_PLANES = 4;

/** FFmpeg's flag of a frame that is needed for others, but is not to go out. */
export const FLAG_DISCARD = 4;

/** A picture outside WASM. */
export interface PictureCopy {
  /** May be longer than the picture, as it is used for one after another. */
  readonly buffer: ArrayBuffer;
  /** Bytes from one line to the next, by plane. */
  readonly strides: readonly number[];
  readonly width: number;
  readonly height: number;
  /** FFmpeg's number of the pixel format. */
  readonly format: number;
  /** They tell whether the picture is interlaced, and which field is first. */
  readonly flags: number;
}

/** One plane of a frame in the memory of WASM. */
interface Plane {
  readonly offset: Pointer;
  readonly stride: number;
  readonly rows: number;
}

/** Where each plane of the frame at `pointer` lies. */
async function planesOf(libav: LibAv, pointer: Pointer): Promise<Plane[]> {
  const height = await libav.AVFrame_height(pointer);
  const format = await libav.AVFrame_format(pointer);
  const chromaShift = await libav.AVPixFmtDescriptor_log2_chroma_h(
    await libav.av_pix_fmt_desc_get(format),
  );
  const planes: Plane[] = [];
  for (let plane = 0; plane < MAX_PLANES; plane += 1) {
    const offset = await libav.AVFrame_data_a(pointer, plane);
    const stride = await libav.AVFrame_linesize_a(pointer, plane);
    if (offset === 0 || stride <= 0) break;
    const isChroma = plane === 1 || plane === 2;
    const rows = isChroma ? Math.ceil(height / 2 ** chromaShift) : height;
    planes.push({ offset, stride, rows });
  }
  return planes;
}

/**
 * Copies the frame at `pointer` out of WASM, for `copyIn` of another Worker.
 * `bufferFor` gives an ArrayBuffer of at least so many bytes.
 */
export async function copyOut(
  libav: LibAv,
  pointer: Pointer,
  bufferFor: (size: number) => ArrayBuffer,
): Promise<PictureCopy> {
  const planes = await planesOf(libav, pointer);
  const buffer = bufferFor(
    planes.reduce((sum, { stride, rows }) => sum + stride * rows, 0),
  );
  const bytes = new Uint8Array(buffer);
  let at = 0;
  for (const { offset, stride, rows } of planes) {
    bytes.set(libav.HEAPU8.subarray(offset, offset + stride * rows), at);
    at += stride * rows;
  }
  return {
    buffer,
    strides: planes.map(({ stride }) => stride),
    width: await libav.AVFrame_width(pointer),
    height: await libav.AVFrame_height(pointer),
    format: await libav.AVFrame_format(pointer),
    flags: await libav.AVFrame_flags(pointer),
  };
}

/** Makes a frame in WASM of what `copyOut` gave, which the caller frees. */
export async function copyIn(
  libav: LibAv,
  { buffer, strides, ...shape }: PictureCopy,
): Promise<Pointer> {
  const pointer = await libav.av_frame_alloc();
  await libav.AVFrame_width_s(pointer, shape.width);
  await libav.AVFrame_height_s(pointer, shape.height);
  await libav.AVFrame_format_s(pointer, shape.format);
  await libav.AVFrame_flags_s(pointer, shape.flags);
  if ((await libav.av_frame_get_buffer(pointer, 0)) < 0) {
    throw new Error("There is no room for a picture.");
  }
  let at = 0;
  for (const [index, plane] of (await planesOf(libav, pointer)).entries()) {
    const stride = strides[index] ?? 0;
    const length = Math.min(stride, plane.stride);
    if (stride === plane.stride) {
      const bytes = new Uint8Array(buffer, at, stride * plane.rows);
      libav.HEAPU8.set(bytes, plane.offset);
    } else {
      for (let row = 0; row < plane.rows; row += 1) {
        const bytes = new Uint8Array(buffer, at + row * stride, length);
        libav.HEAPU8.set(bytes, plane.offset + row * plane.stride);
      }
    }
    at += stride * plane.rows;
  }
  return pointer;
}

/** The pictures that go to an encoder: their size in pixels and pictures a second. */
export interface OutputShape {
  readonly width: number;
  readonly height: number;
  readonly rate: number;
}

/** The most lines of a picture that counts as one of standard definition. */
const SD_LINES = 576;

/**
 * The colours of a picture of this height. Old files seldom tell them, and players
 * then go by the size.
 */
export function coloursOf(height: number): VideoColorSpaceInit {
  const standard = height > SD_LINES ? "bt709" : "smpte170m";
  return {
    primaries: standard,
    transfer: standard,
    matrix: standard,
    fullRange: false,
  };
}

/** A VideoFrame of the 4:2:0 frame at `pointer`, read straight out of WASM. */
export async function videoFrameOf(
  libav: LibAv,
  pointer: Pointer,
  shape: OutputShape,
  time: number,
): Promise<VideoFrame> {
  const planes = await planesOf(libav, pointer);
  const start = Math.min(...planes.map(({ offset }) => offset));
  const end = Math.max(
    ...planes.map(({ offset, stride, rows }) => offset + stride * rows),
  );
  return new VideoFrame(libav.HEAPU8.subarray(start, end), {
    format: "I420",
    codedWidth: shape.width,
    codedHeight: shape.height,
    layout: planes.map(({ offset, stride }) => ({
      offset: offset - start,
      stride,
    })),
    timestamp: Math.round(time * 1e6),
    duration: Math.round(1e6 / shape.rate),
    colorSpace: coloursOf(shape.height),
  });
}
