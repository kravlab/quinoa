// The SRT text that tests make of their Cues.
import { describe, expect, it } from "vitest";
import { srtText, srtTextTogether } from "./srt-text.ts";

describe("srtTextTogether()", () => {
  it("gives a Cue for each text, all from the start to the end", () => {
    expect(
      srtTextTogether(["Hello", "World"], { startMs: 1000, endMs: 2000 }),
    ).toBe(
      "1\n00:00:01,000 --> 00:00:02,000\nHello\n\n2\n00:00:01,000 --> 00:00:02,000\nWorld\n",
    );
  });
});

describe("srtText()", () => {
  it("numbers the Cues from 1 and parts them with a blank line", () => {
    expect(
      srtText([
        { startMs: 1000, endMs: 2000, text: "Hello" },
        { startMs: 3000, endMs: 4000, text: "World" },
      ]),
    ).toBe(
      "1\n00:00:01,000 --> 00:00:02,000\nHello\n\n2\n00:00:03,000 --> 00:00:04,000\nWorld\n",
    );
  });

  it.each([
    { kind: "milliseconds below 100", ms: 7, written: "00:00:00,007" },
    { kind: "a time past a minute", ms: 62_050, written: "00:01:02,050" },
    { kind: "a time past an hour", ms: 3_723_400, written: "01:02:03,400" },
  ])("writes $kind in full", ({ ms, written }) => {
    expect(srtText([{ startMs: ms, endMs: ms, text: "a" }])).toBe(
      `1\n${written} --> ${written}\na\n`,
    );
  });
});
