// The CharsetDetector of the app: the chardet package (ARCH-15).
import { analyse } from "chardet";
import type { CharsetDetector } from "../core/charset-detector.ts";

/**
 * Guesses by the statistics of the bytes; it knows UTF-16 only by its mark.
 * chardet lists ASCII with confidence 0 for bytes it knows nothing of, so what
 * has that confidence is no candidate.
 */
export function createCharsetDetector(): CharsetDetector {
  return {
    detect: (bytes) =>
      analyse(bytes)
        .filter(({ confidence }) => confidence > 0)
        .map(({ name }) => name),
  };
}
