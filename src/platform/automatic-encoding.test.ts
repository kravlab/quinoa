// The automatic Subtitle encoding choice as the app makes it, over the committed
// SRT fixtures (QA-23).
import { describe, expect, it } from "vitest";
import {
  decodeSubtitles,
  type DecodedSubtitles,
} from "../core/subtitles/decoding.ts";
import type { Encoding } from "../core/subtitles/encodings.ts";
import { createCharsetDetector } from "./charset-detector.ts";
import { MISDETECTIONS } from "./testing/misdetections.ts";
import { encodingOf, srtFixtures, type SrtFile } from "./testing/srt-files.ts";
import { createTextDecoding } from "./text-decoding.ts";

/** The automatic choice for a fixture, made as the app makes it. */
const decode = async (fixture: SrtFile) =>
  decodeSubtitles(await fixture.bytes(), {
    textDecoding: createTextDecoding(),
    charsetDetector: createCharsetDetector(),
  });

/** What the choice should be for a fixture, and by which step of SUB-2. */
function expected(
  fixture: SrtFile,
): Pick<DecodedSubtitles, "encoding" | "chosenBy"> {
  const encoding = encodingOf(fixture);
  if (fixture.bom) return { encoding, chosenBy: "byte-order-mark" };
  if (encoding === "UTF-8") return { encoding, chosenBy: "utf-8" };
  if (encoding.startsWith("UTF-16")) return { encoding, chosenBy: "utf-16" };
  // chardet calls GBK by the name of the encoding that extends it.
  return {
    encoding: encoding === "GBK" ? "gb18030" : encoding,
    chosenBy: "detector",
  };
}

/** The fixtures of one length. */
const ofLength = (length: string) =>
  srtFixtures.filter((fixture) => fixture.length === length);

describe("the automatic encoding choice", () => {
  it.each(ofLength("ordinary"))("is right for $name", async (fixture) => {
    expect(await decode(fixture)).toEqual({
      ...expected(fixture),
      text: await fixture.sourceText(),
      hasReplacement: false,
    });
  });

  // It fails for a new misdetection and also for one that has gone away.
  it("is wrong for the short files of the table and no others", async () => {
    const short = ofLength("short");
    const wrong: Record<string, Encoding> = {};
    for (const fixture of short) {
      const { encoding, text } = await decode(fixture);
      const right =
        encoding === expected(fixture).encoding &&
        text === (await fixture.sourceText());
      if (!right) wrong[fixture.name] = encoding;
    }

    expect(short.length).toBeGreaterThan(0);
    expect(wrong).toEqual(MISDETECTIONS);
  });
});
