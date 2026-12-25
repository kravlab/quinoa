// The common form of .idx and .syn: records of a word, a zero byte and numbers.
import { ImportFailure } from "../dictionary-importer.ts";

/**
 * The records of a file held in memory. A large dictionary has millions of them,
 * so there is no object for each: only the place where it starts.
 */
export class Records {
  readonly #bytes: Uint8Array;
  readonly #view: DataView;
  /** How many bytes of numbers a record has. */
  readonly #width: number;
  /** Where each record starts, and the end of the last one. */
  readonly #starts: readonly number[];

  /** Finds the records in the bytes of a whole file, which is damaged if cut. */
  constructor(bytes: Uint8Array, width: number) {
    const starts = [0];
    let at = 0;
    while (at < bytes.length) {
      const zero = bytes.indexOf(0, at);
      at = zero + 1 + width;
      if (zero < 0 || at > bytes.length) {
        throw new ImportFailure("damaged", "Its last record is cut off.");
      }
      starts.push(at);
    }
    this.#bytes = bytes;
    this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    this.#width = width;
    this.#starts = starts;
  }

  /** How many records there are. */
  get count(): number {
    return this.#starts.length - 1;
  }

  /** The bytes of the word of one record. */
  word(index: number): Uint8Array {
    return this.#bytes.subarray(
      this.#starts[index]!,
      this.#starts[index + 1]! - this.#width - 1,
    );
  }

  /** The 32-bit number that starts `offset` bytes into those of a record. */
  uint32(index: number, offset: number): number {
    return this.#view.getUint32(
      this.#starts[index + 1]! - this.#width + offset,
    );
  }
}
