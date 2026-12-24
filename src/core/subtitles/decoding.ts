// How the bytes of a subtitle file become text (SUB-2 to SUB-4). The step of
// the CharsetDetector and the manual choice are not there yet.
import type { TextDecoding } from "../text-decoding.ts";

/** How the encoding of a track was chosen (SUB-4). */
export type EncodingChoice =
  "byte-order-mark" | "utf-8" | "detector" | "fallback" | "manual";

/** The text of a subtitle file, and how it came about (SUB-4). */
export interface DecodedSubtitles {
  /** In NFC, without a byte order mark, its line ends as in the file. */
  readonly text: string;
  /** The name as the Encoding item shows it (SUB-39). */
  readonly encoding: string;
  readonly chosenBy: EncodingChoice;
  /** Whether the text contains U+FFFD (SUB-7). */
  readonly hasReplacement: boolean;
}

/** The byte order marks Quinoa looks for itself (SUB-2). */
const MARKS = [
  { encoding: "UTF-8", mark: [0xef, 0xbb, 0xbf] },
  { encoding: "UTF-16LE", mark: [0xff, 0xfe] },
  { encoding: "UTF-16BE", mark: [0xfe, 0xff] },
];

/** Decodes with the encoding chosen automatically. Never fails for the bytes. */
export function decodeSubtitles(
  bytes: Uint8Array,
  textDecoding: TextDecoding,
): DecodedSubtitles {
  const { encoding, chosenBy } = chooseEncoding(bytes, textDecoding);
  const text = textDecoding.decode(bytes, encoding).normalize("NFC");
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
  textDecoding: TextDecoding,
): Pick<DecodedSubtitles, "encoding" | "chosenBy"> {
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
  return { encoding: "windows-1252", chosenBy: "fallback" };
}
