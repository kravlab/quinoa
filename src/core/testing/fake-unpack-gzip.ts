import { DamagedGzip } from "../dictionaries/gzip.ts";

/** The header flags of the fields that dictzip adds. */
const EXTRA = 4;
const NAME = 8;

/**
 * Stands in for the unpacking of the platform in unit tests. It knows only
 * stored blocks, which hold their data as it is, and of the optional header
 * fields those of dictzip.
 */
export async function* fakeUnpackGzip(
  packed: AsyncIterable<Uint8Array>,
): AsyncGenerator<Uint8Array> {
  const input = new Input(packed);
  const header = await input.take(10);
  if (header[0] !== 0x1f || header[1] !== 0x8b) throw new DamagedGzip();
  const flags = header[3]!;
  if (flags & EXTRA) await input.take(uint16(await input.take(2)));
  if (flags & NAME) while ((await input.take(1))[0] !== 0);
  let length = 0;
  let crc = 0;
  let last = false;
  while (!last) {
    const head = await input.take(5);
    if (head[0]! > 1) throw new Error("The fake knows only stored blocks.");
    last = head[0] === 1;
    const data = await input.take(uint16(head.subarray(1)));
    length += data.length;
    crc = crc32(data, crc);
    yield data;
  }
  const trailer = new DataView((await input.take(8)).buffer);
  const intact =
    trailer.getUint32(0, true) === crc && trailer.getUint32(4, true) === length;
  if (!intact || !(await input.isAtEnd())) throw new DamagedGzip();
}

/** The number in the first two bytes, the low one first. */
const uint16 = ([low, high]: Uint8Array) => low! | (high! << 8);

/** The CRC-32 of the data before, whose own is `before`, and of `data`. */
function crc32(data: Uint8Array, before: number): number {
  let crc = ~before;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return ~crc >>> 0;
}

/** Hands out the bytes of an input in pieces of the wanted size. */
class Input {
  readonly #chunks: AsyncIterator<Uint8Array>;
  #rest = new Uint8Array();

  /** Reads nothing yet. */
  constructor(packed: AsyncIterable<Uint8Array>) {
    this.#chunks = packed[Symbol.asyncIterator]();
  }

  /** The next `length` bytes, in a buffer of their own. */
  async take(length: number): Promise<Uint8Array> {
    while (this.#rest.length < length) {
      if (!(await this.#more())) throw new DamagedGzip();
    }
    const taken = this.#rest.slice(0, length);
    this.#rest = this.#rest.slice(length);
    return taken;
  }

  /** Whether nothing comes after the bytes taken so far. */
  async isAtEnd(): Promise<boolean> {
    while (this.#rest.length === 0 && (await this.#more()));
    return this.#rest.length === 0;
  }

  /** Adds the next chunk to the rest; false when there is none. */
  async #more(): Promise<boolean> {
    const { done, value } = await this.#chunks.next();
    if (done) return false;
    const joined = new Uint8Array(this.#rest.length + value.length);
    joined.set(this.#rest);
    joined.set(value, this.#rest.length);
    this.#rest = joined;
    return true;
  }
}
