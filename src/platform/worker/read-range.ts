// How a range of a picked file is read (ARCH-18). It stands here because a Worker
// may import nothing from the rest of platform, which reads files the same way.

/**
 * The bytes from `offset` on, as `PickedFile.read` gives them. Reads only that
 * range from the disk, so a file may be of any size.
 */
export async function readRange(
  file: Blob,
  offset: number,
  length: number,
): Promise<Uint8Array> {
  const range = file.slice(offset, offset + length);
  return new Uint8Array(await range.arrayBuffer());
}
