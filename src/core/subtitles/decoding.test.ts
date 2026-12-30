import { describe, expect, it } from "vitest";
import { FakeCharsetDetector } from "../testing/fake-charset-detector.ts";
import { FakeTextDecoding } from "../testing/fake-text-decoding.ts";
import { decodeSubtitles } from "./decoding.ts";

/** The fakes, with a detector that answers `labels`. */
const fakes = (...labels: string[]) => ({
  textDecoding: new FakeTextDecoding(),
  charsetDetector: new FakeCharsetDetector(labels),
});

/** The result for a file of these bytes, of which the detector has no idea. */
const decode = (...bytes: number[]) =>
  decodeSubtitles(new Uint8Array(bytes), fakes());

/** "café" with é as the one byte 0xE9, which is not UTF-8. */
const CAFE = new Uint8Array([0x63, 0x61, 0x66, 0xe9]);

describe("decodeSubtitles()", () => {
  it("decodes a file without a byte order mark as UTF-8", () => {
    expect(decode(0x63, 0x61, 0x66, 0xc3, 0xa9)).toEqual({
      text: "caf\u00e9",
      encoding: "UTF-8",
      chosenBy: "utf-8",
      hasReplacement: false,
    });
  });

  it.each([
    { encoding: "UTF-8", bytes: [0xef, 0xbb, 0xbf, 0x68, 0x69] },
    { encoding: "UTF-16LE", bytes: [0xff, 0xfe, 0x68, 0, 0x69, 0] },
    { encoding: "UTF-16BE", bytes: [0xfe, 0xff, 0, 0x68, 0, 0x69] },
  ])("takes $encoding from its byte order mark", ({ encoding, bytes }) => {
    expect(decode(...bytes)).toEqual({
      text: "hi",
      encoding,
      chosenBy: "byte-order-mark",
      hasReplacement: false,
    });
  });

  it("takes the detector's best candidate that can be decoded", () => {
    expect(decodeSubtitles(CAFE, fakes("UTF-32", "ISO-8859-1"))).toEqual({
      text: "caf\u00e9",
      encoding: "windows-1252",
      chosenBy: "detector",
      hasReplacement: false,
    });
  });

  it("takes the first of two candidates that can be decoded", () => {
    expect(
      decodeSubtitles(CAFE, fakes("UTF-16BE", "windows-1252")),
    ).toMatchObject({ encoding: "UTF-16BE", chosenBy: "detector" });
  });

  // x-user-defined can be decoded, but is not accepted (SUB-1).
  it("passes over a candidate that is not accepted", () => {
    const decoding = fakes("x-user-defined", "windows-1252");
    decoding.textDecoding.nameOf = (label) => label;

    expect(decodeSubtitles(CAFE, decoding)).toMatchObject({
      encoding: "windows-1252",
      chosenBy: "detector",
    });
  });

  it.each([
    { chosenBy: "byte-order-mark", bytes: [0xef, 0xbb, 0xbf, 0x68] },
    { chosenBy: "utf-8", bytes: [0x68] },
    { chosenBy: "utf-16", bytes: [0x68, 0] },
  ])(
    "leaves the detector out of a choice by $chosenBy",
    ({ chosenBy, bytes }) => {
      const result = decodeSubtitles(new Uint8Array(bytes), fakes("UTF-16BE"));

      expect(result.chosenBy).toBe(chosenBy);
    },
  );

  /** What the detector is given of a file of `length` ASCII and these letters. */
  const examined = (length: number, ...letters: number[]) => {
    const bytes = new Uint8Array(length).fill(0x61);
    for (const offset of letters) bytes[offset] = 0xe9;
    const given: Uint8Array[] = [];
    decodeSubtitles(bytes, {
      ...fakes(),
      charsetDetector: { detect: (part) => (given.push(part), []) },
    });
    return given.map((part) => ({
      offset: part.byteOffset,
      length: part.length,
      isView: part.buffer === bytes.buffer,
    }));
  };

  it("gives the detector at most 256 KiB of a large file (SUB-2)", () => {
    expect(examined(300 * 1024, 0)).toEqual([
      { offset: 0, length: 262_144, isView: true },
    ]);
  });

  // Up to 256 KiB from that letter on: the first of these files ends before.
  it.each([
    { length: 300 * 1024, letter: 262_144, part: 44 * 1024 },
    { length: 600 * 1024, letter: 300 * 1024, part: 262_144 },
  ])(
    "gives the detector $part bytes from a first letter at $letter (SUB-2)",
    ({ length, letter, part }) => {
      expect(examined(length, letter)).toEqual([
        { offset: letter, length: part, isView: true },
      ]);
    },
  );

  it("gives the detector the whole of a small file", () => {
    expect(examined(100, 99)).toEqual([
      { offset: 0, length: 100, isView: true },
    ]);
  });

  it("falls back to windows-1252 for bytes that are not UTF-8", () => {
    expect(decode(...CAFE)).toEqual({
      text: "caf\u00e9",
      encoding: "windows-1252",
      chosenBy: "fallback",
      hasReplacement: false,
    });
  });

  // "hi" without a mark is valid UTF-8 too, as text with U+0000.
  it.each([
    { encoding: "UTF-16LE", bytes: [0x68, 0, 0x69, 0] },
    { encoding: "UTF-16BE", bytes: [0, 0x68, 0, 0x69] },
  ])("knows $encoding by where its 0x00 are", ({ encoding, bytes }) => {
    expect(decode(...bytes)).toEqual({
      text: "hi",
      encoding,
      chosenBy: "utf-16",
      hasReplacement: false,
    });
  });

  // Of 20 bytes 10 are at odd offsets, of 22 bytes 11.
  it.each([
    { zeros: [1], length: 20, encoding: "UTF-16LE" },
    { zeros: [1], length: 22, encoding: "windows-1252" },
    { zeros: [0], length: 20, encoding: "UTF-16BE" },
    { zeros: [0], length: 22, encoding: "windows-1252" },
    { zeros: [0, 1], length: 20, encoding: "windows-1252" },
    { zeros: [0, 1, 3], length: 20, encoding: "UTF-16LE" },
    { zeros: [0, 1, 2], length: 20, encoding: "UTF-16BE" },
  ])(
    "takes $length bytes with 0x00 at $zeros for $encoding",
    ({ zeros, length, encoding }) => {
      const bytes = Array.from({ length }, (_, offset) =>
        zeros.includes(offset) ? 0 : 0x61,
      );

      expect(decode(...bytes).encoding).toBe(encoding);
    },
  );

  // Its mark, read as windows-1252, is three characters of the text.
  it("decodes with a manual choice, whatever the automatic one", () => {
    const marked = new Uint8Array([0xef, 0xbb, 0xbf, 0x68]);

    expect(decodeSubtitles(marked, fakes("UTF-8"), "windows-1252")).toEqual({
      text: "\u00ef\u00bb\u00bfh",
      encoding: "windows-1252",
      chosenBy: "manual",
      hasReplacement: false,
    });
  });

  it("says that a manual choice gave U+FFFD", () => {
    expect(decodeSubtitles(CAFE, fakes(), "UTF-8")).toEqual({
      text: "caf\ufffd",
      encoding: "UTF-8",
      chosenBy: "manual",
      hasReplacement: true,
    });
  });

  it("keeps the marked encoding for invalid bytes and says so", () => {
    expect(decode(0xef, 0xbb, 0xbf, 0x61, 0xff)).toEqual({
      text: "a\ufffd",
      encoding: "UTF-8",
      chosenBy: "byte-order-mark",
      hasReplacement: true,
    });
  });

  // "e" and a combining acute accent become the one character U+00E9.
  it("normalizes the text to NFC", () => {
    expect(decode(0x65, 0xcc, 0x81).text).toBe("\u00e9");
  });

  it("leaves the line ends to the parser", () => {
    expect(decode(0x61, 0x0d, 0x0a, 0x62, 0x0d).text).toBe("a\r\nb\r");
  });

  it("decodes an empty file as empty UTF-8 text", () => {
    expect(decode()).toEqual({
      text: "",
      encoding: "UTF-8",
      chosenBy: "utf-8",
      hasReplacement: false,
    });
  });

  it("reports a U+FFFD that valid UTF-8 writes", () => {
    expect(decode(0x61, 0xef, 0xbf, 0xbd)).toEqual({
      text: "a\ufffd",
      encoding: "UTF-8",
      chosenBy: "utf-8",
      hasReplacement: true,
    });
  });
});
