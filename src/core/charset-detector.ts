// The detection seam of ARCH-15: which encodings the bytes of a file may be in.

/** Guesses encodings from the bytes alone. */
export interface CharsetDetector {
  /**
   * The labels of the encodings the bytes may be in, the best first; empty when
   * it has no idea. A label need not be one that any TextDecoder knows. The
   * bytes are left as they are.
   */
  detect(bytes: Uint8Array): readonly string[];
}
