// THROWAWAY PROTOTYPE. Decoded pictures on their way between the memory of one
// libav.js, that of the other Worker's, and WebCodecs.
import { SD_COLOURS } from "./codecs.js";

const MAX_PLANES = 4;

/** FFmpeg's mark of a frame that is needed for others, but is not to go out. */
export const AV_FRAME_FLAG_DISCARD = 4;
export const AV_FRAME_FLAG_INTERLACED = 8;

/** Where each plane of the frame at `pointer` lies in the memory of WASM. */
async function planesOf(libav, pointer) {
  const height = await libav.AVFrame_height(pointer);
  const format = await libav.AVFrame_format(pointer);
  const chromaShift = await libav.AVPixFmtDescriptor_log2_chroma_h(
    await libav.av_pix_fmt_desc_get(format),
  );
  const planes = [];
  for (let plane = 0; plane < MAX_PLANES; plane++) {
    const offset = await libav.AVFrame_data_a(pointer, plane);
    const stride = await libav.AVFrame_linesize_a(pointer, plane);
    if (!offset || stride <= 0) break;
    const isChroma = plane === 1 || plane === 2;
    const rows = isChroma ? Math.ceil(height / 2 ** chromaShift) : height;
    planes.push({ offset, stride, rows });
  }
  return planes;
}

/**
 * Copies the frame at `pointer` out of WASM, for `copyIn` of the other Worker.
 * `bufferFor` gives an ArrayBuffer of at least so many bytes.
 */
export async function copyOut(libav, pointer, bufferFor) {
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
    // They tell whether the picture is interlaced, and which field is first.
    flags: await libav.AVFrame_flags(pointer),
  };
}

/** Makes a frame in WASM of what `copyOut` gave; returns its pointer. */
export async function copyIn(libav, { buffer, strides, ...shape }) {
  const pointer = await libav.av_frame_alloc();
  await libav.AVFrame_width_s(pointer, shape.width);
  await libav.AVFrame_height_s(pointer, shape.height);
  await libav.AVFrame_format_s(pointer, shape.format);
  await libav.AVFrame_flags_s(pointer, shape.flags);
  const result = await libav.av_frame_get_buffer(pointer, 0);
  if (result < 0) {
    throw new Error(`No room for a picture: ${await libav.ff_error(result)}`);
  }
  const planes = await planesOf(libav, pointer);
  let at = 0;
  for (const [plane, { offset, stride, rows }] of planes.entries()) {
    const given = strides[plane];
    if (given === stride) {
      const bytes = new Uint8Array(buffer, at, stride * rows);
      libav.HEAPU8.set(bytes, offset);
    } else {
      const length = Math.min(given, stride);
      for (let row = 0; row < rows; row++) {
        const bytes = new Uint8Array(buffer, at + row * given, length);
        libav.HEAPU8.set(bytes, offset + row * stride);
      }
    }
    at += given * rows;
  }
  return pointer;
}

/**
 * A VideoFrame of the 4:2:0 frame at `pointer`, read straight from the memory of
 * WASM. `size` is that of the result. With `oneField` it takes every second line
 * of each plane, which is the upper field of an interlaced picture.
 */
export async function videoFrameOf(libav, pointer, size, time, oneField) {
  const lines = oneField ? 2 : 1;
  const planes = (await planesOf(libav, pointer)).map(
    ({ offset, stride }, plane) => ({
      offset,
      stride: stride * lines,
      rows: plane === 0 ? size.height : size.height / 2,
    }),
  );
  const start = Math.min(...planes.map(({ offset }) => offset));
  const end = Math.max(
    ...planes.map(({ offset, stride, rows }) => offset + stride * rows),
  );
  return new VideoFrame(libav.HEAPU8.subarray(start, end), {
    format: "I420",
    codedWidth: size.width,
    codedHeight: size.height,
    layout: planes.map(({ offset, stride }) => ({
      offset: offset - start,
      stride,
    })),
    timestamp: Math.round(time * 1e6),
    duration: Math.round(1e6 / size.fps),
    colorSpace: SD_COLOURS,
  });
}
