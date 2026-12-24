import { describe, expect, it } from "vitest";
import { FakeTextDecoding } from "../testing/fake-text-decoding.ts";
import { decodeSubtitles } from "./decoding.ts";

/** The result for a file of these bytes. */
const decode = (...bytes: number[]) =>
  decodeSubtitles(new Uint8Array(bytes), new FakeTextDecoding());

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

  // "café" with é as the one byte 0xE9, which is not UTF-8.
  it("falls back to windows-1252 for bytes that are not UTF-8", () => {
    expect(decode(0x63, 0x61, 0x66, 0xe9)).toEqual({
      text: "caf\u00e9",
      encoding: "windows-1252",
      chosenBy: "fallback",
      hasReplacement: false,
    });
  });

  // UTF-16LE "hi" without a mark is valid UTF-8 too, as text with U+0000.
  it("does not take bytes with a 0x00 for UTF-8", () => {
    expect(decode(0x68, 0, 0x69, 0)).toEqual({
      text: "h\u0000i\u0000",
      encoding: "windows-1252",
      chosenBy: "fallback",
      hasReplacement: false,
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
