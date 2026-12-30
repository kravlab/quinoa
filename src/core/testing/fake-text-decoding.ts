import type { DecoderFor } from "../dictionaries/hunspell/encoding.ts";
import type { TextDecoding } from "../text-decoding.ts";

/**
 * Stands in for the decoder of the platform in unit tests. It knows only the
 * names UTF-8, UTF-16LE, UTF-16BE and windows-1252 and, of their other labels,
 * iso-8859-1. Decoding throws a RangeError for everything else.
 */
export class FakeTextDecoding implements TextDecoding {
  /** The encoding of one of the labels above. */
  nameOf(label: string): string | null {
    return NAMES.get(label.toLowerCase()) ?? null;
  }

  /** Puts U+FFFD where the bytes are invalid. */
  decode(bytes: Uint8Array, encoding: string): string {
    return decodeBytes(bytes, encoding).text;
  }

  /** Gives up on the first invalid byte. */
  decodeStrictly(bytes: Uint8Array, encoding: string): string | null {
    const { text, valid } = decodeBytes(bytes, encoding);
    return valid ? text : null;
  }
}

/** Stands in for the decoders of Hunspell files, for the labels the fake knows. */
export const fakeDecoderFor: DecoderFor = (label) => {
  const decoding = new FakeTextDecoding();
  const name = decoding.nameOf(label);
  return name === null ? null : (bytes) => decoding.decode(bytes, name);
};

/** The labels the fake knows, in lower case, and the encoding of each. */
const NAMES: ReadonlyMap<string, string> = new Map([
  ["utf-8", "utf-8"],
  ["utf-16le", "utf-16le"],
  ["utf-16be", "utf-16be"],
  ["windows-1252", "windows-1252"],
  ["iso-8859-1", "windows-1252"],
]);

/** The text of the bytes, and whether all of them were valid. */
interface Decoded {
  readonly text: string;
  readonly valid: boolean;
}

/** Decodes with the encoding of this label, in any case. */
function decodeBytes(bytes: Uint8Array, label: string): Decoded {
  const name = NAMES.get(label.toLowerCase());
  if (name === undefined) {
    throw new RangeError(`The fake knows no encoding "${label}".`);
  }
  // windows-1252 has no byte order mark, and no byte is invalid in it.
  if (name === "windows-1252") {
    return { text: windows1252(bytes), valid: true };
  }
  const { text, valid } = unicode(bytes, name);
  return { text: withoutMark(text), valid };
}

/** Decodes one of the Unicode encodings; its byte order mark stays. */
function unicode(bytes: Uint8Array, name: string): Decoded {
  return name === "utf-8" ? utf8(bytes) : utf16(bytes, name === "utf-16le");
}

/** Decodes UTF-8, slowly only where it is not valid. */
function utf8(bytes: Uint8Array): Decoded {
  const strict = strictUtf8(bytes);
  return strict === null
    ? { text: replacingUtf8(bytes), valid: false }
    : { text: strict, valid: true };
}

/** A byte as `decodeURIComponent` reads it. */
const percent = (byte: number) => `%${byte.toString(16).padStart(2, "0")}`;

/** Null when the bytes are not UTF-8: overlong forms and surrogates are not. */
function strictUtf8(bytes: Uint8Array): string | null {
  try {
    // One call for the whole input: a file can be 10 MiB.
    return decodeURIComponent(Array.from(bytes, percent).join(""));
  } catch {
    return null;
  }
}

/** Decodes sequence by sequence; a byte that starts no valid one is U+FFFD. */
function replacingUtf8(bytes: Uint8Array): string {
  let text = "";
  let at = 0;
  while (at < bytes.length) {
    const length = sequenceLength(bytes[at]!);
    const character = strictUtf8(bytes.subarray(at, at + length));
    text += character ?? "\ufffd";
    at += character === null ? 1 : length;
  }
  return text;
}

/** How many bytes the sequence with this first byte takes. */
function sequenceLength(first: number): number {
  if (first >= 0xf0) return 4;
  if (first >= 0xe0) return 3;
  return first >= 0xc0 ? 2 : 1;
}

/** Invalid are a surrogate without its pair and an odd last byte. */
function utf16(bytes: Uint8Array, littleEndian: boolean): Decoded {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const units = Array.from({ length: bytes.length >> 1 }, (_, index) =>
    String.fromCharCode(view.getUint16(index * 2, littleEndian)),
  ).join("");
  // With the u flag a pair is one character, so only a lone one matches.
  const paired = units.replace(/\p{Surrogate}/gu, "\ufffd");
  const rest = bytes.length % 2 === 0 ? "" : "\ufffd";
  return { text: paired + rest, valid: paired === units && rest === "" };
}

/** What bytes 0x80 to 0x9F stand for; every other byte is its code point. */
const WINDOWS_1252_HIGH =
  "\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021" +
  "\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f" +
  "\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014" +
  "\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178";

/** Decodes byte by byte. */
function windows1252(bytes: Uint8Array): string {
  return Array.from(
    bytes,
    (byte) => WINDOWS_1252_HIGH[byte - 0x80] ?? String.fromCharCode(byte),
  ).join("");
}

/** The text without the byte order mark it may start with. */
function withoutMark(text: string): string {
  return text.startsWith("\ufeff") ? text.slice(1) : text;
}
