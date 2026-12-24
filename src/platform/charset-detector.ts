// The CharsetDetector of the app: the chardet package (ARCH-15).
import { analyse } from "chardet";
import type { CharsetDetector } from "../core/charset-detector.ts";

/**
 * How much of a file is examined (SUB-2): chardet takes seconds for the largest
 * files, and the page does not respond meanwhile.
 */
const EXAMINED_BYTES = 256 * 1024;

/** Guesses by the statistics of the bytes; it knows UTF-16 only by its mark. */
export function createCharsetDetector(): CharsetDetector {
  return {
    detect: (bytes) =>
      analyse(bytes.subarray(0, EXAMINED_BYTES)).map(({ name }) => name),
  };
}
