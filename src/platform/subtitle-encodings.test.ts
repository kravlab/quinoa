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
