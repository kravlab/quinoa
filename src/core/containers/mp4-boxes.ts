// The boxes that MP4 and QuickTime files are made of (ISO/IEC 14496-12): a size, a
// type of four characters, the content, which can be boxes again.
import type { PickedFile } from "../file-access.ts";
import {
  MAX_PARTS,
  NotUnderstood,
  numberIn,
  readAll,
  typeIn,
} from "./header-reading.ts";

/** Where a box is in the file. */
export interface Box {
  readonly type: string;
  /** The first byte of its content. */
  readonly data: number;
  /** The first byte after it. */
  readonly end: number;
}

/** The boxes directly in another one, by type; the first one of a type counts. */
export type Children = ReadonlyMap<string, Box>;

/** The bytes that a size and a type take together. */
const HEADER_BYTES = 8;

/** The size that says that the real one follows the type, and how many bytes that has. */
const LONG_SIZE = 1;
const LONG_SIZE_BYTES = 8;

/**
 * How many boxes of one file are looked at. They are counted over all levels,
 * because many short lists cost as much as a long one.
 */
const MAX_BOXES = 10 * MAX_PARTS;

/** The first box of a file, of which old QuickTime files have no `ftyp`. */
const FIRST_BOXES = ["ftyp", "moov", "mdat", "wide", "free", "skip"];

/** Whether a file with this start is made of these boxes. */
export const startsWithBox = (start: Uint8Array): boolean =>
  FIRST_BOXES.includes(typeIn(start.subarray(4, 8)));

/** Reads the boxes of one file by their headers alone, with small reads. */
export class BoxReader {
  readonly #file: PickedFile;
  /** How many boxes were looked at. */
  #count = 0;

  constructor(file: PickedFile) {
    this.#file = file;
  }

  /** The boxes of the file itself, one after another. */
  topLevel(): AsyncGenerator<Box> {
    return this.#between(0, this.#file.size);
  }

  /** The boxes directly in `parent`, from its byte `from` on. */
  inside(parent: Box, from = 0): AsyncGenerator<Box> {
    return this.#between(parent.data + from, parent.end);
  }

  /** The boxes directly in `parent` by their types. */
  async childrenOf(parent: Box, from = 0): Promise<Children> {
    const children = new Map<string, Box>();
    for await (const box of this.inside(parent, from)) {
      if (!children.has(box.type)) children.set(box.type, box);
    }
    return children;
  }

  /** The first `length` bytes of the content of `box`. */
  async startOf({ data, end }: Box, length: number): Promise<Uint8Array> {
    if (length > end - data) throw new NotUnderstood("A box is too short.");
    return readAll(this.#file, data, length);
  }

  /** The whole content of `box`. */
  contentOf(box: Box): Promise<Uint8Array> {
    return this.startOf(box, box.end - box.data);
  }

  /** The boxes from `from` to `to`. */
  async *#between(from: number, to: number): AsyncGenerator<Box> {
    let at = from;
    // QuickTime can end a list with four zero bytes, which are no box.
    while (at + HEADER_BYTES <= to) {
      const box = await this.#boxAt(at, to);
      yield box;
      at = box.end;
    }
  }

  /** The box that starts at `at` in a parent that ends at `to`. */
  async #boxAt(at: number, to: number): Promise<Box> {
    this.#count += 1;
    if (this.#count > MAX_BOXES) throw new NotUnderstood("Too many boxes.");
    const bytes = await readAll(this.#file, at, HEADER_BYTES);
    let size = numberIn(bytes.subarray(0, 4));
    let data = at + HEADER_BYTES;
    if (size === LONG_SIZE) {
      size = numberIn(await readAll(this.#file, data, LONG_SIZE_BYTES));
      data += LONG_SIZE_BYTES;
    }
    // The size 0 stands for all that is left.
    const end = size === 0 ? to : at + size;
    if (end < data || end > to)
      throw new NotUnderstood("A box has no such size.");
    return { type: typeIn(bytes.subarray(4)), data, end };
  }
}
