// The decoding seam of ARCH-15: how the bytes of a file become text.

/**
 * Decodes bytes by a label of the WHATWG Encoding Standard, written in any
 * case. Both decoding methods throw a RangeError for a label that is not one.
 *
 * A byte order mark of that encoding at the start is not part of the text. Line
 * ends and everything else are left as they are: nothing is normalized.
 */
export interface TextDecoding {
  /** Never fails for the bytes: what is invalid becomes U+FFFD. */
  decode(bytes: Uint8Array, encoding: string): string;
  /** Null when anything in the bytes is invalid. */
  decodeStrictly(bytes: Uint8Array, encoding: string): string | null;
  /**
   * The name, in lower case, of the encoding that `label` stands for, as
   * "ISO-8859-1" stands for "windows-1252"; null when it cannot be decoded by.
   */
  nameOf(label: string): string | null;
}
