// The accepted encodings and core's decoding with an explicit one, on the real
// TextDecoder and over the committed SRT fixtures (QA-23).
import { describe, expect, it } from "vitest";
import { decodeSubtitles } from "../core/subtitles/decoding.ts";
import { ENCODING_GROUPS } from "../core/subtitles/encodings.ts";
import { createCharsetDetector } from "./charset-detector.ts";
import { encodingOf, srtFixtures } from "./testing/srt-files.ts";
import { createTextDecoding } from "./text-decoding.ts";

const textDecoding = createTextDecoding();
const decoding = { textDecoding, charsetDetector: createCharsetDetector() };

describe("the accepted encodings", () => {
  it.each(ENCODING_GROUPS.flatMap(({ encodings }) => [...encodings]))(
    "TextDecoder knows %s under this name",
    (name) => {
      expect(textDecoding.nameOf(name)).toBe(name.toLowerCase());
    },
  );
});

describe("the SRT fixtures decoded with their own encoding", () => {
  // Nine languages, each short and long, in six forms of Unicode and, for the
  // ten pairs of a language and a legacy encoding, in that.
  it("are all there", () => {
    expect(srtFixtures).toHaveLength(2 * (9 * 6 + 10));
  });

  it.each(srtFixtures)("gives the source text of $name", async (fixture) => {
    const encoding = encodingOf(fixture);

    const decoded = decodeSubtitles(await fixture.bytes(), decoding, encoding);

    expect(decoded).toEqual({
      text: await fixture.sourceText(),
      encoding,
      chosenBy: "manual",
      hasReplacement: false,
    });
  });
});

describe("a text that the detector takes for another encoding", () => {
  /** "СТОЙ!" in KOI8-R as the one Cue of an SRT file. */
  const bytes = new Uint8Array([
    ...new TextEncoder().encode("1\n00:00:01,000 --> 00:00:02,000\n"),
    ...[0xf3, 0xf4, 0xef, 0xea, 0x21, 0x0a],
  ]);

  // The Greek letters of the same bytes.
  it("is read wrong by the automatic choice", () => {
    expect(decodeSubtitles(bytes, decoding)).toMatchObject({
      text: expect.stringContaining("στοκ!"),
      encoding: "ISO-8859-7",
      chosenBy: "detector",
    });
  });

  it("is read right with the manual choice (QA-23)", () => {
    expect(decodeSubtitles(bytes, decoding, "KOI8-R")).toMatchObject({
      text: "1\n00:00:01,000 --> 00:00:02,000\nСТОЙ!\n",
      chosenBy: "manual",
    });
  });
});

describe("the automatic choice over the real seams", () => {
  // Not UTF-8, without a 0x00, and nothing chardet knows an encoding by.
  it("falls back to windows-1252 (SUB-2)", () => {
    const bytes = new Uint8Array([0x31, 0x0a, 0x81, 0x0a]);

    expect(decodeSubtitles(bytes, decoding)).toMatchObject({
      encoding: "windows-1252",
      chosenBy: "fallback",
    });
  });

  // "e" and a combining acute accent become the one character U+00E9.
  it("normalizes the text to NFC (SUB-3)", () => {
    const bytes = new Uint8Array([0x65, 0xcc, 0x81]);

    expect(decodeSubtitles(bytes, decoding).text).toBe("\u00e9");
  });

  // The sentence starts after the first 256 KiB, in which every byte is ASCII.
  it("reads windows-1251 text that follows 256 KiB of ASCII (SUB-2)", () => {
    const sentence =
      "Мы шли вдоль реки, пока не стемнело, и говорили обо всём.";
    const cue = "1\n00:00:01,000 --> 00:00:02,000\nWe walked along.\n\n";
    const ascii = cue.repeat(Math.ceil((256 * 1024) / cue.length) + 1);
    const bytes = new Uint8Array([
      ...new TextEncoder().encode(ascii),
      // windows-1251 puts U+0410 to U+044F at 0xC0 to 0xFF, "ё" at 0xB8.
      ...Array.from(sentence, (character) => {
        if (character === "ё") return 0xb8;
        const code = character.charCodeAt(0);
        return code < 0x410 ? code : code - 0x350;
      }),
    ]);

    expect(decodeSubtitles(bytes, decoding)).toEqual({
      text: ascii + sentence,
      encoding: "windows-1251",
      chosenBy: "detector",
      hasReplacement: false,
    });
  });
});
