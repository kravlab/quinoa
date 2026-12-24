// How the bytes of a subtitle file become text (SUB-2 to SUB-4).
import type { CharsetDetector } from "../charset-detector.ts";
import type { TextDecoding } from "../text-decoding.ts";
import { findEncoding, type Encoding } from "./encodings.ts";

/** The seams that reading a subtitle file goes through (ARCH-15). */
export interface SubtitleDecoding {
  readonly textDecoding: TextDecoding;
  readonly charsetDetector: CharsetDetector;
}

/** How the encoding of a track was chosen (SUB-4). */
export type EncodingChoice =
  "byte-order-mark" | "utf-8" | "utf-16" | "detector" | "fallback" | "manual";

/** The text of a subtitle file, and how it came about (SUB-4). */
export interface DecodedSubtitles {
  /** In NFC, without a byte order mark, its line ends as in the file. */
  readonly text: string;
  /** The name as the Encoding item shows it (SUB-39). */
  readonly encoding: Encoding;
  readonly chosenBy: EncodingChoice;
  /** Whether the text contains U+FFFD (SUB-7). */
  readonly hasReplacement: boolean;
}

/** The encoding of a file, and how it was found. */
export type ChosenEncoding = Pick<DecodedSubtitles, "encoding" | "chosenBy">;

/** The byte order marks Quinoa looks for itself (SUB-2). */
const MARKS = [
  { encoding: "UTF-8", mark: [0xef, 0xbb, 0xbf] },
  { encoding: "UTF-16LE", mark: [0xff, 0xfe] },
  { encoding: "UTF-16BE", mark: [0xfe, 0xff] },
] as const;

/**
 * How much of a file the detector examines (SUB-2): chardet takes seconds for
 * the largest files, and the page does not respond meanwhile.
 */
const EXAMINED_BYTES = 256 * 1024;

/**
 * Decodes with `manual`, the encoding the user chose, or without one with the
 * encoding chosen automatically. Never fails for the bytes.
 */
export function decodeSubtitles(
  bytes: Uint8Array,
  decoding: SubtitleDecoding,
  manual?: Encoding,
): DecodedSubtitles {
  const { encoding, chosenBy }: ChosenEncoding = manual
    ? { encoding: manual, chosenBy: "manual" }
    : chooseEncoding(bytes, decoding);
  const text = decoding.textDecoding.decode(bytes, encoding).normalize("NFC");
  return {
    text,
    encoding,
    chosenBy,
    hasReplacement: text.includes("\ufffd"),
  };
}

/** The first step of SUB-2 that succeeds. */
function chooseEncoding(
  bytes: Uint8Array,
  { textDecoding, charsetDetector }: SubtitleDecoding,
): ChosenEncoding {
  const marked = MARKS.find(({ mark }) =>
    mark.every((byte, index) => bytes[index] === byte),
  );
  if (marked) {
    return { encoding: marked.encoding, chosenBy: "byte-order-mark" };
  }
  // BOM-less UTF-16 passes strict UTF-8, as text full of U+0000.
  if (
    !bytes.includes(0) &&
    textDecoding.decodeStrictly(bytes, "UTF-8") !== null
  ) {
    return { encoding: "UTF-8", chosenBy: "utf-8" };
  }
  const utf16 = utf16ByZeros(bytes);
  if (utf16) return { encoding: utf16, chosenBy: "utf-16" };
  for (const label of charsetDetector.detect(examinedPart(bytes))) {
    const name = textDecoding.nameOf(label);
    const encoding = name === null ? null : findEncoding(name);
    if (encoding) return { encoding, chosenBy: "detector" };
  }
  return { encoding: "windows-1252", chosenBy: "fallback" };
}

/**
 * The part of the file that the detector examines (SUB-2), as a view: its start,
 * or, when all of that is ASCII and so tells no encoding from another, as much
 * from the first byte of 0x80 or more on.
 */
function examinedPart(bytes: Uint8Array): Uint8Array {
  const first = bytes.findIndex((byte) => byte >= 0x80);
  const start = first < EXAMINED_BYTES ? 0 : first;
  return bytes.subarray(start, start + EXAMINED_BYTES);
}

/**
 * The UTF-16 without a byte order mark that the places of the 0x00 point to
 * (SUB-2, step 3); null when to neither. The line ends, digits and spaces of a
 * subtitle file put a 0x00 into the high byte of their code units.
 */
function utf16ByZeros(bytes: Uint8Array): Encoding | null {
  let even = 0;
  let odd = 0;
  for (let offset = 0; offset < bytes.length; offset++) {
    if (bytes[offset] !== 0) continue;
    if (offset % 2 === 0) even += 1;
    else odd += 1;
  }
  const oddOffsets = Math.floor(bytes.length / 2);
  const evenOffsets = bytes.length - oddOffsets;
  if (even < odd && odd * 10 >= oddOffsets) return "UTF-16LE";
  if (odd < even && even * 10 >= evenOffsets) return "UTF-16BE";
  return null;
}
