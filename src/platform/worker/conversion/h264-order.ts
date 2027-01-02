// The order in which the pictures of H.264 are shown, from the numbers that they carry
// themselves: an AVI tells only in which order they are decoded.
import { BitReader } from "./bit-reader.ts";
import { readH264Sequence, type H264Sequence } from "./h264-sequence.ts";
import {
  H264_SEQUENCE_HEADER,
  h264SequenceHeader,
  unescaped,
  unitsOfH264,
} from "./nal-units.ts";

/** The types of the units that begin a picture: an ordinary one, and a fresh start. */
const PICTURE = 1;
const FRESH_START = 5;

/** More than any picture counts up to until the next fresh start. */
const BETWEEN_STARTS = 2 ** 33;

/** Tells where each picture is in the order of being shown. */
export class H264Order {
  readonly #header: Uint8Array;
  /** Tells how to read the numbers of the pictures. */
  #counting: H264Sequence | null;
  /** Counts the fresh starts, after each of which the numbers begin at 0. */
  #starts = 0;
  /** The number of the last picture that others are made from, in its two parts. */
  #high = 0;
  #low = 0;
  /** Counts the pictures, for a stream whose order is that of decoding. */
  #count = 0;

  /** `header` is the one of the stream. */
  constructor(header: Uint8Array) {
    this.#header = header;
    const sequence = h264SequenceHeader(header);
    this.#counting = sequence && readH264Sequence(sequence);
  }

  /** A number that is the greater, the later the picture of the next packet is shown. */
  next(data: Uint8Array): number {
    this.#count += 1;
    for (const unit of unitsOfH264(data, this.#header)) {
      const type = (unit[0] ?? 0) & 31;
      if (type === H264_SEQUENCE_HEADER) {
        this.#counting = readH264Sequence(unit);
      }
      if (type === PICTURE || type === FRESH_START) {
        const { orderBits } = this.#counting ?? { orderBits: null };
        if (orderBits === null) break;
        return this.#read(unit, this.#counting!, orderBits);
      }
    }
    return this.#count;
  }

  /** Reads the beginning of a picture (7.3.3), and counts on from the last (8.2.1.1). */
  #read(unit: Uint8Array, counting: H264Sequence, orderBits: number): number {
    const isFresh = ((unit[0] ?? 0) & 31) === FRESH_START;
    const isReference = ((unit[0] ?? 0) & 0x60) !== 0;
    // What is read lies within the first bytes.
    const picture = new BitReader(unescaped(unit.subarray(1, 40)));
    picture.golomb();
    picture.golomb();
    picture.golomb();
    if (counting.isSplit) picture.bits(2);
    picture.bits(counting.frameBits);
    if (counting.hasFields && picture.bits(1) === 1) picture.bits(1);
    if (isFresh) {
      picture.golomb();
      this.#starts += 1;
      this.#high = 0;
      this.#low = 0;
    }
    const low = picture.bits(orderBits);
    const range = 2 ** orderBits;
    const step = low - this.#low;
    let high = this.#high;
    if (step <= -range / 2) high += range;
    else if (step > range / 2) high -= range;
    if (isReference) {
      this.#high = high;
      this.#low = low;
    }
    return this.#starts * BETWEEN_STARTS + high + low;
  }
}
