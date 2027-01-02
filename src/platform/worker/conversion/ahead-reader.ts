// Reads a file ahead of the demuxer, so that decoding goes on while the device
// fetches the next bytes. Measured on a phone: without it a third of the time went
// into waiting (docs/research/video-conversion-on-a-phone.md).
import { readRange } from "../read-range.ts";

/**
 * Bytes read at a place that nobody foresaw: few, as a seek tries several. Some of
 * them lie before the place, as the next try is often just there.
 */
const JUMP_BYTES = 512 * 1024;
const JUMP_BACK_BYTES = 128 * 1024;

/** Bytes read at a time ahead of the demuxer. */
const AHEAD_BYTES = 2 * 1024 * 1024;

/** Blocks read ahead, and blocks kept in all; the longest unused one leaves. */
const BLOCKS_AHEAD = 2;
const BLOCKS_KEPT = 5;

/** A stretch of the file that is read or being read. */
interface Block {
  readonly start: number;
  readonly end: number;
  readonly bytes: Promise<Uint8Array>;
}

/**
 * Gives pieces of a file by position. A block knows the bytes it covers, so a jump
 * can only miss the cache, never get the bytes of another place.
 */
export class AheadReader {
  readonly #file: Blob;
  /** The longest unused one first. */
  #blocks: Block[] = [];
  /** The block that was asked for last. */
  #current: Block | null = null;
  /** How many reads are under way. */
  #active = 0;
  #isAhead = false;
  /** What `allow` has set. */
  #limit = Infinity;
  /** What has been given without a jump since the last `allow`. */
  #stretch = { start: 0, end: 0 };
  #hasRefused = false;
  /** Why the file could not be read, which FFmpeg does not tell; null if it could. */
  failure: { readonly cause: unknown } | null = null;

  /** Reads nothing yet. */
  constructor(file: Blob) {
    this.#file = file;
  }

  /** From now on the file is read in order: reads ahead of the last place. */
  goAhead(): void {
    this.#isAhead = true;
    this.#readAhead();
  }

  /** From now on the places jump about: reads only what is asked for. */
  holdAhead(): void {
    this.#isAhead = false;
  }

  /**
   * From now on refuses to give more than `limit` bytes that follow each other, until it
   * is called again: FFmpeg looks for the next packet in all that is behind the last one,
   * and if that is no video, in all of the file.
   */
  allow(limit: number): void {
    this.#limit = limit;
    this.#stretch = { start: 0, end: 0 };
    this.#hasRefused = false;
  }

  /** Whether `allow` has made it refuse something since. */
  get hasRefused(): boolean {
    return this.#hasRefused;
  }

  /**
   * The bytes from `position` on: at least one, unless the file ends there, and as
   * many as the block holds, which may be fewer than `length`; null for a refusal.
   */
  async bytesAt(position: number, length: number): Promise<Uint8Array | null> {
    const { start, end } = this.#stretch;
    if (position < start || position > end) {
      this.#stretch = { start: position, end: position };
    } else if (position - start >= this.#limit) {
      this.#hasRefused = true;
      return null;
    }
    const bytes = await this.#read(position, length);
    const reached = Math.max(this.#stretch.end, position + bytes.length);
    this.#stretch = { start: this.#stretch.start, end: reached };
    return bytes;
  }

  /** As `bytesAt`, without a refusal. */
  async #read(position: number, length: number): Promise<Uint8Array> {
    if (position >= this.#file.size) return new Uint8Array(0);
    const block = this.#blockAt(position) ?? this.#loadAround(position, length);
    this.#current = block;
    this.#markUsed(block);
    this.#readAhead();
    try {
      const bytes = await block.bytes;
      return bytes.subarray(position - block.start);
    } catch (cause) {
      this.failure ??= { cause };
      throw cause;
    }
  }

  /** The block that covers `position`, if there is one. */
  #blockAt(position: number): Block | undefined {
    return this.#blocks.find(
      ({ start, end }) => position >= start && position < end,
    );
  }

  /** Makes `block` the last one to leave. */
  #markUsed(block: Block): void {
    this.#blocks = [...this.#blocks.filter((one) => one !== block), block];
  }

  /** Reads what is asked for at a place that no block covers. */
  #loadAround(position: number, length: number): Block {
    // Where the block before ends the file goes on, and no try comes before it.
    const isNext = position === this.#current?.end;
    const back = isNext ? 0 : Math.min(position, JUMP_BACK_BYTES);
    return this.#load(position - back, Math.max(back + length, JUMP_BYTES));
  }

  /** Starts to read a block. */
  #load(start: number, length: number): Block {
    const end = Math.min(start + length, this.#file.size);
    const bytes = readRange(this.#file, start, end - start);
    const block = { start, end, bytes };
    this.#blocks.push(block);
    if (this.#blocks.length > BLOCKS_KEPT) this.#blocks.shift();
    this.#active += 1;
    block.bytes
      .catch(() => {
        // Whoever awaits the block gets the error. One read ahead has nobody yet:
        // the demuxer asks for it once more when it gets there, or never.
        this.#isAhead = false;
        this.#blocks = this.#blocks.filter((other) => other !== block);
      })
      .finally(() => {
        this.#active -= 1;
        this.#readAhead();
      });
    return block;
  }

  /**
   * Reads the first block that is missing after the current one. One at a time: a
   * started read cannot be taken back, and after a jump it is in the way.
   */
  #readAhead(): void {
    if (!this.#isAhead || !this.#current || this.#active > 0) return;
    let { end } = this.#current;
    for (let count = 0; count < BLOCKS_AHEAD; count += 1) {
      if (end >= this.#file.size) return;
      const block = this.#blockAt(end);
      if (!block) {
        this.#load(end, AHEAD_BYTES);
        return;
      }
      ({ end } = block);
    }
  }
}
