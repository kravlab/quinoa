// The TextDecoding of the app: the TextDecoder of the browser (ARCH-15).
import type { TextDecoding } from "../core/text-decoding.ts";

/** Knows every encoding that the browser does. */
export function createTextDecoding(): TextDecoding {
  return {
    decode: (bytes, encoding) => new TextDecoder(encoding).decode(bytes),
    decodeStrictly(bytes, encoding) {
      // Made outside the try: an unknown label is not a matter of the bytes.
      const decoder = new TextDecoder(encoding, { fatal: true });
      try {
        return decoder.decode(bytes);
      } catch (cause) {
        // What TextDecoder throws for invalid bytes.
        if (cause instanceof TypeError) return null;
        throw cause;
      }
    },
    nameOf(label) {
      try {
        return new TextDecoder(label).encoding;
      } catch (cause) {
        // What TextDecoder throws for a label it does not take.
        if (cause instanceof RangeError) return null;
        throw cause;
      }
    },
  };
}
