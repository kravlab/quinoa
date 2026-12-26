// How the bytes of Hunspell files become text.
import { linesOf, optionsOf } from "./affix-lines.ts";
import { DamagedHunspell } from "./damage.ts";

/** Decodes bytes. It never fails: what is invalid becomes U+FFFD. */
export type Decode = (bytes: Uint8Array) => string;

/**
 * Gives the decoder for an encoding named by a label of the WHATWG Encoding
 * Standard, or null when the label is not one.
 */
export type DecoderFor = (label: string) => Decode | null;

/** The encoding of files that do not name one. */
const DEFAULT_LABEL = "iso-8859-1";

/** The labels of encodings that Hunspell knows by a name of its own. */
const LABELS: ReadonlyMap<string, string> = new Map([
  ["microsoft-cp1251", "windows-1251"],
  ["tis620-2533", "tis-620"],
]);

/** The start of a file without the byte order mark of UTF-8, if it has one. */
export const withoutMark = (start: Uint8Array): Uint8Array =>
  start[0] === 0xef && start[1] === 0xbb && start[2] === 0xbf
    ? start.subarray(3)
    : start;

/** How the texts and the flags of an .aff and its .dic are decoded. */
export interface FileDecoders {
  readonly decode: Decode;
  /** The same function as `decode`, unless the flags have another encoding. */
  readonly decodeFlags: Decode;
}

/** The decoder for a label, or damage of the line of the .aff that wants it. */
function known(decoderFor: DecoderFor, label: string, line: number): Decode {
  const decode = decoderFor(label);
  if (decode) return decode;
  throw new DamagedHunspell(".aff", line, `"${label}" is no known encoding.`);
}

/**
 * The decoders for what the SET and FLAG lines of an .aff say. The lines
 * themselves are ASCII and can be read before that is known. Flags can be UTF-8 in
 * a file that is not; their bytes make no sense in its own encoding then.
 */
export function decodersOf(
  aff: Uint8Array,
  decoderFor: DecoderFor,
): FileDecoders {
  const ascii = known(decoderFor, DEFAULT_LABEL, 1)(aff);
  const options = optionsOf(linesOf(ascii));
  const set = options.get("SET") ?? { value: DEFAULT_LABEL, line: 1 };
  const label = LABELS.get(set.value.toLowerCase()) ?? set.value;
  const decode = known(decoderFor, label, set.line);
  const flag = options.get("FLAG");
  const separate = flag?.value === "UTF-8" && label.toLowerCase() !== "utf-8";
  return {
    decode,
    decodeFlags: separate ? known(decoderFor, "utf-8", flag.line) : decode,
  };
}
