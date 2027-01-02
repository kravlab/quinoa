// What the sequence header of H.264 tells that no container has to (ITU-T H.264, 7.3.2.1.1
// and annex E). FFmpeg reads it in its decoder, which this build leaves out.
import { BitReader } from "./bit-reader.ts";
import type { Fraction } from "./libav.ts";
import { unescaped } from "./nal-units.ts";

/** The profiles whose sequence header tells more of the colours. */
const HIGH_PROFILES = [100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134];

/** The shapes of a pixel that have a number, from 1 on (table E-1). */
const PIXELS: readonly Fraction[] = [
  [1, 1],
  [12, 11],
  [10, 11],
  [16, 11],
  [40, 33],
  [24, 11],
  [20, 11],
  [32, 11],
  [80, 33],
  [18, 11],
  [15, 11],
  [64, 33],
  [160, 99],
  [4, 3],
  [3, 2],
  [2, 1],
];

/** In the place of such a number: the two sides follow. */
const MEASURED = 255;

/** The most steps in which the pictures are counted; only a broken header tells more. */
const MOST_STEPS = 255;

/** What a sequence header tells. */
export interface H264Sequence {
  /** Whether each colour is a picture of its own. */
  readonly isSplit: boolean;
  /** Bits of the number of a frame. */
  readonly frameBits: number;
  /** Bits of the number of a picture; null when its order is counted another way. */
  readonly orderBits: number | null;
  readonly hasFields: boolean;
  /** Width by height of one pixel; null when it does not tell. */
  readonly pixel: Fraction | null;
}

/** Passes over one list of factors for the frequencies. */
function skipFactors(sequence: BitReader, size: number): void {
  let last = 8;
  let next = 8;
  for (let at = 0; at < size; at += 1) {
    if (next !== 0) next = (last + sequence.signedGolomb() + 256) % 256;
    if (next !== 0) last = next;
  }
}

/** Passes over what tells the colours; gives whether each is a picture of its own. */
function readColours(sequence: BitReader): boolean {
  const colours = sequence.golomb();
  const isSplit = colours === 3 && sequence.bits(1) === 1;
  sequence.golomb();
  sequence.golomb();
  sequence.bits(1);
  const lists = sequence.bits(1) === 0 ? 0 : colours === 3 ? 12 : 8;
  for (let list = 0; list < lists; list += 1) {
    if (sequence.bits(1) === 1) skipFactors(sequence, list < 6 ? 16 : 64);
  }
  return isSplit;
}

/** Reads how the order of the pictures is counted; gives the bits of their numbers. */
function readOrder(sequence: BitReader): number | null {
  const kind = sequence.golomb();
  if (kind === 0) return sequence.golomb() + 4;
  if (kind === 1) {
    sequence.bits(1);
    sequence.signedGolomb();
    sequence.signedGolomb();
    const count = Math.min(sequence.golomb(), MOST_STEPS);
    for (let at = 0; at < count; at += 1) sequence.signedGolomb();
  }
  return null;
}

/** Reads the shape of a pixel, the first thing in the part about being shown. */
function readPixel(sequence: BitReader): Fraction | null {
  const isTold = sequence.bits(1) === 1 && sequence.bits(1) === 1;
  if (!isTold) return null;
  const number = sequence.bits(8);
  if (number !== MEASURED) return PIXELS[number - 1] ?? null;
  const across = sequence.bits(16);
  const down = sequence.bits(16);
  return across > 0 && down > 0 ? [across, down] : null;
}

/** Reads the unit that is a sequence header. */
export function readH264Sequence(unit: Uint8Array): H264Sequence {
  const sequence = new BitReader(unescaped(unit.subarray(1)));
  const profile = sequence.bits(8);
  // The limits of the profile, and the level.
  sequence.bits(16);
  sequence.golomb();
  const isSplit = HIGH_PROFILES.includes(profile) && readColours(sequence);
  const frameBits = sequence.golomb() + 4;
  const orderBits = readOrder(sequence);
  // How many pictures others are made from, and the size in blocks.
  sequence.golomb();
  sequence.bits(1);
  sequence.golomb();
  sequence.golomb();
  const hasFields = sequence.bits(1) === 0;
  if (hasFields) sequence.bits(1);
  sequence.bits(1);
  // What is cut off at the four sides.
  if (sequence.bits(1) === 1) {
    for (let side = 0; side < 4; side += 1) sequence.golomb();
  }
  const pixel = readPixel(sequence);
  return { isSplit, frameBits, orderBits, hasFields, pixel };
}
