// How the header of a video is read, whatever the container: a damaged or hostile
// file costs little and never more than what its header would have told.
import type { PickedFile } from "../file-access.ts";

/** The header is damaged, cut off or of a form that Quinoa does not know. */
export class NotUnderstood extends Error {
  override readonly name = "NotUnderstood";
}

/**
 * How many parts are looked at one after another, elements of an MKV or boxes of
 * an MP4: far more than a real header has at one level.
 */
export const MAX_PARTS = 1000;

/**
 * The most bytes that one read takes, 4 MiB. The entries of all tracks fit in it
 * many times over; a header that asks for more is damaged.
 */
const MAX_READ_BYTES = 4 * 1024 * 1024;

/**
 * The `length` bytes of the file from `offset` on. Rejects with NotUnderstood when
 * the file ends before that or `length` is senseless, and else only as `file.read`
 * does.
 */
export async function readAll(
  file: PickedFile,
  offset: number,
  length: number,
): Promise<Uint8Array> {
  if (length > MAX_READ_BYTES) {
    throw new NotUnderstood("A part of the header is too large.");
  }
  const bytes = await file.read(offset, length);
  if (bytes.length < length) throw new NotUnderstood("The file is cut off.");
  return bytes;
}

/** The type that four bytes stand for, a character for each. */
export const typeIn = (bytes: Uint8Array): string =>
  String.fromCharCode(...bytes);

/** The number that these bytes hold, the high one first. */
export function numberIn(bytes: Iterable<number>): number {
  let value = 0;
  for (const byte of bytes) value = value * 256 + byte;
  return value;
}
