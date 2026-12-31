// The elements that MKV and WebM files are made of (EBML, RFC 8794): an id, the
// size of the data, the data, which can be elements again.
import { MAX_PARTS, NotUnderstood, numberIn } from "../header-reading.ts";

/** Where an element is, counted from the start of what it was read from. */
export interface Element {
  readonly id: number;
  /** Its first byte. */
  readonly start: number;
  /** The first byte of its data. */
  readonly data: number;
  /** The first byte after it; Infinity when the size is not told. */
  readonly end: number;
}

/** The most bytes that an id and a size take together. */
export const MAX_HEADER_BYTES = 12;

/**
 * How many bytes the number of variable length at `at` takes, told by the zeros
 * its first byte starts with; more than `most` are not allowed.
 */
function lengthAt(bytes: Uint8Array, at: number, most: number): number {
  const length = Math.clz32(bytes[at] ?? 0) - 23;
  if (length > most || at + length > bytes.length) {
    throw new NotUnderstood("There is no id or size of an element.");
  }
  return length;
}

/** The element that starts at `at` in `bytes`, which need not hold its data. */
export function elementAt(bytes: Uint8Array, at: number): Element {
  const sizeAt = at + lengthAt(bytes, at, 4);
  const data = sizeAt + lengthAt(bytes, sizeAt, 8);
  // The highest bit that is set only tells the length. It is taken off before the
  // bytes are added up: with it a size of 8 bytes would be no exact number.
  const mask = 0x7f >> (data - sizeAt - 1);
  const [first = 0, ...rest] = bytes.subarray(sizeAt, data);
  // Only ones stand for a size that is not told.
  const isTold = (first & mask) !== mask || rest.some((byte) => byte !== 0xff);
  const size = isTold ? numberIn([first & mask, ...rest]) : Infinity;
  return {
    id: numberIn(bytes.subarray(at, sizeAt)),
    start: at,
    data,
    end: data + size,
  };
}

/**
 * The elements in `bytes` from `from` to `to`, one after another. It throws
 * NotUnderstood for one that goes on behind `to`, and when there are too many.
 */
export function* elementsIn(
  bytes: Uint8Array,
  from = 0,
  to = bytes.length,
): Generator<Element> {
  let at = from;
  for (let count = 0; at < to; count += 1) {
    if (count === MAX_PARTS) throw new NotUnderstood("Too many elements.");
    const element = elementAt(bytes, at);
    if (element.end > to) throw new NotUnderstood("An element is too long.");
    yield element;
    at = element.end;
  }
}

/** The elements directly in `parent`, by id; the last one of an id counts. */
export function childrenOf(
  bytes: Uint8Array,
  parent: Element,
): ReadonlyMap<number, Element> {
  const children = new Map<number, Element>();
  for (const child of elementsIn(bytes, parent.data, parent.end)) {
    children.set(child.id, child);
  }
  return children;
}

/** The data of an element that `bytes` holds. */
export const dataOf = (bytes: Uint8Array, { data, end }: Element) =>
  bytes.subarray(data, end);

/** The number that an element holds, in 8 bytes at most. */
export function uintOf(bytes: Uint8Array, element: Element): number {
  const data = dataOf(bytes, element);
  if (data.length > 8) throw new NotUnderstood("A number is too long.");
  return numberIn(data);
}
