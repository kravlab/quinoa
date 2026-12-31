import type { Replacement } from "../audio/audio-header.ts";

/** A copy of the bytes of a file with the replacements of its header in it. */
export function changed(
  bytes: Uint8Array,
  replacements: readonly Replacement[],
): Uint8Array {
  const copy = bytes.slice();
  for (const { offset, bytes: other } of replacements) copy.set(other, offset);
  return copy;
}
