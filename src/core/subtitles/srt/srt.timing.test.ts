import { describe, expect, it } from "vitest";
import { srt } from "./srt.ts";

/** A run in the default style. */
const plain = (text: string) => ({
  text,
  italic: false,
  bold: false,
  underline: false,
  colour: null,
});

/** The start and end of every Cue of a text. */
const times = (text: string) =>
  srt.parse(text).cues.map((cue) => [cue.startMs, cue.endMs]);

describe("SRT timing line", () => {
  it("gives a Cue with integer-millisecond times and its text", () => {
    expect(srt.parse("1\n01:02:03,004 --> 01:02:05,600\nHello\n")).toEqual({
      cues: [{ startMs: 3723004, endMs: 3725600, runs: [plain("Hello")] }],
      skipped: null,
    });
  });

  it.each([
    ["dots before the milliseconds", "0:0:1.5 --> 0:0:2.50", [1005, 2050]],
    ["a comma and a dot mixed", "0:0:1,5 --> 0:0:2.7", [1005, 2007]],
    ["no spaces around the arrow", "0:0:1,0-->0:0:2,0", [1000, 2000]],
    ["spaces and tabs", " \t 0:0:1,0 \t -->\t  0:0:2,0 \t", [1000, 2000]],
    ["text after the end time", "0:0:1,0 --> 0:0:2,0 X1:5 Y1:9", [1000, 2000]],
    ["text glued to the end time", "0:0:1,0 --> 0:0:2,0x", [1000, 2000]],
    [
      "long fields, 59 minutes and seconds",
      "100:059:0059,999 --> 101:00:00,000",
      [363599999, 363600000],
    ],
  ])("reads %s", (_form, line, expected) => {
    expect(times(`${line}\nHello`)).toEqual([expected]);
  });

  it("recognizes content by a valid timing line anywhere in it", () => {
    expect(srt.matchesContent("Title\r\n\r\n0:0:1,0 --> 0:0:2,0\rHi")).toBe(
      true,
    );
  });

  // Recognition asks for a valid line, so it shows which lines are not.
  it.each([
    ["->", "0:0:1,0 -> 0:0:2,0"],
    ["missing hours", "0:1,0 --> 0:2,0"],
    ["missing milliseconds", "0:0:1 --> 0:0:2"],
    ["a minus sign before the start", "-0:0:1,0 --> 0:0:2,0"],
    ["a minus sign before the end", "0:0:1,0 --> -0:0:2,0"],
    ["minute 60", "0:60:1,0 --> 0:61:2,0"],
    ["second 60", "0:0:1,0 --> 0:0:60,0"],
    ["four digits of milliseconds", "0:0:1,0000 --> 0:0:2,0"],
    ["four digits after the end time", "0:0:1,0 --> 0:0:2,0000"],
    ["a no-break space by the arrow", "0:0:1,0\u00a0--> 0:0:2,0"],
    ["text before the start time", "at 0:0:1,0 --> 0:0:2,0"],
    ["400-digit hours", `${"9".repeat(400)}:0:1,0 --> 0:0:2,0`],
    ["a time beyond exact integers", "9999999999:0:0,0 --> 9999999999:0:1,0"],
  ])("does not take a line with %s for a timing line", (_flaw, line) => {
    expect(srt.matchesContent(line)).toBe(false);
  });
});
