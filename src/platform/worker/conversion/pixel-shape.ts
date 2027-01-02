// The shape of a pixel where libav.js has no function for it.
import type { Fraction, LibAv, Pointer, Stream } from "./libav.ts";

/**
 * Where FFmpeg's AVStream has its `sample_aspect_ratio`, in bytes, and AVCodecParameters
 * as well. Measured on this build; a new one needs it checked.
 */
const PIXEL_AT = 64;

/** The two numbers of the fraction in the structure at `at`. */
const fractionIn = (libav: LibAv, at: Pointer) =>
  new Int32Array(libav.HEAPU8.buffer, at + PIXEL_AT, 2);

/**
 * The shape of a pixel that the container tells of; null when it tells none. It goes
 * before that of the codec, as in FFmpeg's `av_guess_sample_aspect_ratio`: H.263 has
 * none of square pixels at its usual size.
 */
export function pixelOfContainer(
  libav: LibAv,
  stream: Stream,
): Fraction | null {
  const [across = 0, down = 0] = fractionIn(libav, stream.ptr);
  return across > 0 && down > 0 ? [across, down] : null;
}

/** Puts the shape of a pixel into AVCodecParameters. */
export function setPixel(
  libav: LibAv,
  parameters: Pointer,
  pixel: Fraction,
): void {
  fractionIn(libav, parameters).set(pixel);
}
