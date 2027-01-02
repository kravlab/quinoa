// Reads the headers of codecs bit by bit.

/** Gives the bits of some bytes in their order; zeros behind the end. */
export class BitReader {
  readonly #bytes: Uint8Array;
  /** The next bit. */
  #at = 0;

  /** Starts at the first bit. */
  constructor(bytes: Uint8Array) {
    this.#bytes = bytes;
  }

  /** The next `count` bits as a number. */
  bits(count: number): number {
    let value = 0;
    for (let bit = 0; bit < count; bit += 1, this.#at += 1) {
      const byte = this.#bytes[this.#at >> 3] ?? 0;
      value = value * 2 + ((byte >> (7 - (this.#at & 7))) & 1);
    }
    return value;
  }

  /** The next number in the code of H.264 that is shorter for smaller ones. */
  golomb(): number {
    let zeros = 0;
    // No number has more, so that this ends behind the last byte as well.
    while (zeros < 32 && this.bits(1) === 0) zeros += 1;
    return 2 ** zeros - 1 + this.bits(zeros);
  }

  /** As `golomb`, for numbers that may be below 0. */
  signedGolomb(): number {
    const code = this.golomb();
    return code % 2 === 1 ? (code + 1) / 2 : -code / 2;
  }
}

/** Writes bits into bytes. */
export class BitWriter {
  #bits = "";

  /** Adds `value` in `count` bits. */
  add(value: number, count: number): this {
    this.#bits += value.toString(2).padStart(count, "0");
    return this;
  }

  /** All of it, filled up with zeros to whole bytes. */
  bytes(): Uint8Array<ArrayBuffer> {
    const bytes = this.#bits.match(/.{1,8}/g) ?? [];
    return Uint8Array.from(bytes, (bits) => parseInt(bits.padEnd(8, "0"), 2));
  }
}
