/**
 * The text of these bytes in UTF-8, or null when they are not UTF-8. core has no
 * TextDecoder, but the language reads the same bytes as the percent escapes of a
 * URI component.
 */
export function utf8Text(bytes: Uint8Array): string | null {
  const escapes = Array.from(
    bytes,
    (byte) => `%${byte.toString(16).padStart(2, "0")}`,
  );
  try {
    return decodeURIComponent(escapes.join(""));
  } catch {
    return null;
  }
}

/**
 * The text of a field in UTF-8 that zero bytes can fill up to its size: what is in
 * front of the first of them. Null when the bytes are not UTF-8.
 */
export const zeroFilledText = (bytes: Uint8Array): string | null =>
  utf8Text(bytes)?.split("\0", 1)[0] ?? null;
