import { describe, expect, it } from "vitest";
import { findFormat, formatOf, SUBTITLE_FORMATS } from "./formats.ts";
import { srt } from "./srt/srt.ts";

/** A text with a valid timing line, and one without. */
const SRT_TEXT = "1\n00:00:01,000 --> 00:00:02,000\nHello\n";
const OTHER_TEXT = "Hello\n";

describe("subtitle format registry", () => {
  it("holds SRT only", () => {
    expect(SUBTITLE_FORMATS).toEqual([srt]);
    expect(srt.id).toBe("srt");
  });

  it.each(["Episode 1.srt", "Episode 1.SrT", ".srt"])(
    "takes %j for SRT by its name, whatever its content",
    (name) => {
      expect(findFormat(name, OTHER_TEXT)).toBe(srt);
    },
  );

  it.each(["Episode 1", "Episode 1.txt", "Episode 1.srt.bak", "srt", ""])(
    "takes %j for SRT when its content has a valid timing line",
    (name) => {
      expect(findFormat(name, SRT_TEXT)).toBe(srt);
    },
  );

  it.each(["Episode 1", "Episode 1.txt", "Episode 1.srt.bak", "srt", ""])(
    "finds no format for %j without a timing line",
    (name) => {
      expect(findFormat(name, OTHER_TEXT)).toBeNull();
    },
  );

  it("gives the format of a stored id", () => {
    expect(formatOf("srt")).toBe(srt);
  });
});
