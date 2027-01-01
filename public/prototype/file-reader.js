// THROWAWAY PROTOTYPE. Reads the file ahead of the demuxer, so that decoding goes
// on while the device fetches the next bytes.

/**
 * Bytes read at a place that nobody foresaw: little, as a seek tries several.
 * Some of them lie before the place, as the next try is often just there.
 */
const JUMP_BYTES = 512 * 1024;
const JUMP_BACK_BYTES = 128 * 1024;

/** Bytes read at a time ahead of the demuxer. */
const AHEAD_BYTES = 2 * 1024 * 1024;

/** Blocks read ahead, and blocks kept in all; the longest unused one leaves. */
const BLOCKS_AHEAD = 2;
const BLOCKS_KEPT = 5;

/** Blocks that `fileSpeed` reads. */
const SPEED_BLOCKS = 4;

/** An empty record of reads. */
const noReads = () => ({ blocks: 0, bytes: 0, milliseconds: 0 });

/** Reads a stretch of `blob` and adds it to the record `reads`. */
async function readInto(reads, blob, start, end) {
  const begin = performance.now();
  const bytes = new Uint8Array(await blob.slice(start, end).arrayBuffer());
  reads.blocks++;
  reads.bytes += bytes.length;
  reads.milliseconds += performance.now() - begin;
  return bytes;
}

/** What reading `blob` block by block takes while nothing else runs. */
export async function fileSpeed(blob) {
  const reads = noReads();
  const size = Math.min(blob.size, SPEED_BLOCKS * AHEAD_BYTES);
  for (let start = 0; start < size; start += AHEAD_BYTES) {
    await readInto(reads, blob, start, start + AHEAD_BYTES);
  }
  return reads;
}

/**
 * Gives pieces of a file by position. A block knows the bytes it covers, so a
 * jump can only miss the cache, never get the bytes of another place.
 */
export class AheadReader {
  constructor(blob) {
    this.blob = blob;
    /** Blocks that are read or being read, the longest unused one first. */
    this.blocks = [];
    this.active = 0;
    this.isAhead = false;
    this.resetReads();
  }

  /** Starts the record of reads anew. */
  resetReads() {
    this.reads = noReads();
  }

  /** From now on the file is read in order: reads ahead of the last place. */
  goAhead() {
    this.isAhead = true;
    this.#readAhead();
  }

  /** From now on the places jump about: reads only what is asked for. */
  holdAhead() {
    this.isAhead = false;
  }

  /**
   * The bytes from `position` on: at least one, unless the file ends there, and
   * as many as the block holds, which may be fewer than `length`.
   */
  async bytesAt(position, length) {
    if (position >= this.blob.size) return new Uint8Array(0);
    const block = this.#blockAt(position) ?? this.#loadAround(position, length);
    this.current = block;
    this.#markUsed(block);
    this.#readAhead();
    const bytes = await block.bytes;
    return bytes.subarray(position - block.start);
  }

  /** Forgets everything. */
  close() {
    this.isAhead = false;
    this.blocks.length = 0;
  }

  #blockAt(position) {
    return this.blocks.find(
      ({ start, end }) => position >= start && position < end,
    );
  }

  #markUsed(block) {
    this.blocks.splice(this.blocks.indexOf(block), 1);
    this.blocks.push(block);
  }

  #loadAround(position, length) {
    // Where the block before ends the file goes on, and no try comes before it.
    const isNext = position === this.current?.end;
    const back = isNext ? 0 : Math.min(position, JUMP_BACK_BYTES);
    return this.#load(position - back, Math.max(back + length, JUMP_BYTES));
  }

  #load(start, length) {
    const block = { start, end: Math.min(start + length, this.blob.size) };
    this.blocks.push(block);
    if (this.blocks.length > BLOCKS_KEPT) this.blocks.shift();
    block.bytes = this.#read(block);
    // Whoever awaits the block gets the error; a block read ahead has nobody yet.
    block.bytes.catch(() => {});
    return block;
  }

  async #read(block) {
    this.active++;
    try {
      return await readInto(this.reads, this.blob, block.start, block.end);
    } catch (error) {
      // The demuxer asks for it once more when it gets there, or never.
      this.isAhead = false;
      this.blocks = this.blocks.filter((other) => other !== block);
      throw error;
    } finally {
      this.active--;
      this.#readAhead();
    }
  }

  /**
   * Reads the first block that is missing after the current one. One at a time:
   * a started read cannot be taken back, and after a jump it is in the way.
   */
  #readAhead() {
    if (!this.isAhead || !this.current || this.active > 0) return;
    let { end } = this.current;
    for (let count = 0; count < BLOCKS_AHEAD; count++) {
      if (end >= this.blob.size) return;
      const block = this.#blockAt(end);
      if (!block) {
        this.#load(end, AHEAD_BYTES);
        return;
      }
      ({ end } = block);
    }
  }
}
