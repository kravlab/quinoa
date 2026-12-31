// What the builders of small video files are made with.

/** The parts one after another. */
export function bytesOf(
  ...parts: readonly (Uint8Array | readonly number[])[]
): Uint8Array {
  return Uint8Array.from(parts.flatMap((part) => [...part]));
}

/** The bytes of a number, the high one first, `length` of them or as few as hold it. */
export function bigEndian(value: number, length = 1): number[] {
  const bytes: number[] = [];
  for (let rest = value; rest > 0 || bytes.length < length;) {
    bytes.unshift(rest % 256);
    rest = Math.floor(rest / 256);
  }
  return bytes;
}
