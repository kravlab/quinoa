import type { PickedFile } from "../file-access.ts";

/**
 * A file of any size of which only some parts are written; the rest reads as
 * zeros. It records what was read, for tests about large files and about what a
 * reader leaves alone.
 */
export class SparseFile implements PickedFile {
  readonly name: string;
  readonly size: number;
  /** Every range asked of `read`, as its first byte and the one after it. */
  readonly ranges: (readonly [from: number, to: number])[] = [];
  readonly #parts: ReadonlyMap<number, Uint8Array>;

  /** `parts` has the written bytes by their offset. */
  constructor(
    name: string,
    size: number,
    parts: ReadonlyMap<number, Uint8Array>,
  ) {
    this.name = name;
    this.size = size;
    this.#parts = parts;
  }

  async read(offset: number, length: number): Promise<Uint8Array> {
    this.ranges.push([offset, offset + length]);
    const end = Math.min(offset + length, this.size);
    const bytes = new Uint8Array(Math.max(end - offset, 0));
    for (const [at, part] of this.#parts) {
      const from = Math.max(at, offset);
      const to = Math.min(at + part.length, end);
      if (from < to)
        bytes.set(part.subarray(from - at, to - at), from - offset);
    }
    return bytes;
  }
}
