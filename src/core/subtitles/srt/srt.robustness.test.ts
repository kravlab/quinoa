import { describe, expect, it } from "vitest";
import { srt } from "./srt.ts";
import { run, runsOf } from "./testing/runs.ts";

const TIMING = "0:0:1,0 --> 0:0:2,0";

describe("SRT odd input", () => {
  it.each([
    "",
    "\n",
    "\r\r\n",
    "1",
    "1\n2\n3",
    "-->",
    "-->\n-->",
    "->",
    "<",
    "{\\",
    "&#;",
    `${"9".repeat(400)}:0:1,0 --> ${"9".repeat(400)}:0:2,0\nHello`,
  ])("gives no Cue and does not throw for %j", (text) => {
    expect(srt.parse(text).cues).toEqual([]);
  });

  it.each(["<", "{\\", "&#;", "}", ">", "<font color="])(
    "keeps the Cue text %j",
    (line) => {
      expect(runsOf(line)).toEqual([run(line)]);
    },
  );

  // Lines this long would outlast the test limit if scanned again and again.
  it.each([
    ["override blocks that are not closed", "{\\"],
    ["tags that are not closed", "<a "],
    ["lone angle brackets", "<"],
    ["colons between digits", "1:"],
    ["times without an arrow", "1:1 "],
    ["digits", "1"],
    ["ampersands", "&#1"],
  ])("reads a line of a megabyte of %s", (_what, piece) => {
    const line = piece.repeat(1_000_000 / piece.length).trim();

    expect(runsOf(line)).toEqual([run(line)]);
  });

  it("reads a tag of a megabyte of attributes", () => {
    const spaces = " ".repeat(500_000);
    const names = "a".repeat(500_000);

    expect(runsOf(`<font ${names}${spaces}color=red>a`)).toEqual([
      run("a", { colour: "#ff0000" }),
    ]);
  });

  it("reads a file of 50,000 blocks", () => {
    /** One numbered block of the file, with a time line and a line of text. */
    const block = (index: number) => {
      const minutes = Math.floor(index / 60);
      return `${index + 1}\n0:${minutes % 60}:${index % 60},0 --> ${
        Math.floor(minutes / 60) + 1
      }:0:0,0\nLine ${index}\n`;
    };
    const file = Array.from({ length: 50_000 }, (_, index) => block(index));

    const { cues, skipped } = srt.parse(file.join("\n"));

    expect(cues).toHaveLength(50_000);
    expect(skipped).toBeNull();
  });

  it("reads a Cue of 100,000 lines", () => {
    const lines = Array.from({ length: 100_000 }, () => "<i>a</i>");

    const { cues } = srt.parse([TIMING, ...lines].join("\n"));

    expect(cues[0]?.runs.length).toBe(199_999);
  });
});
