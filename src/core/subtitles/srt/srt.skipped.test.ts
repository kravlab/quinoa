import { describe, expect, it } from "vitest";
import { srt } from "./srt.ts";

const AT_1 = "00:00:01,000 --> 00:00:02,000";
const AT_3 = "00:00:03,000 --> 00:00:04,000";

/** What a file of these lines gives: the text of each Cue, and what is left out. */
function read(...lines: string[]) {
  const { cues, skipped } = srt.parse(lines.join("\n"));
  return {
    texts: cues.map((cue) => cue.runs.map((run) => run.text).join("")),
    skipped,
  };
}

describe("SRT broken timing lines", () => {
  it.each([
    "00:00:02,500 -> 00:00:02,900",
    "00:00:02,500->00:00:02,900",
    "0:02 -> 0:03",
    "00:00:02.5 \t->\t 00:00:02",
    "00:00:02,500 --> soon",
    "-->",
    "look --> here",
    "00:00:02 --> 00:00:03",
    "-00:00:02,500 --> 00:00:02,900",
  ])("skips the block that %j starts, up to the next Cue", (broken) => {
    expect(
      read("1", AT_1, "One", "", "2", broken, "Lost", "", AT_3, "Three"),
    ).toEqual({
      texts: ["One", "Three"],
      skipped: { count: 1, firstLine: 6 },
    });
  });

  it.each([
    "Go -> there",
    "1:00 -> now",
    "now -> 1:00",
    "1 -> 2",
    "1:00 - > 2:00",
  ])("keeps %j as text, its -> not being between two times", (line) => {
    expect(read(AT_1, line)).toEqual({ texts: [line], skipped: null });
  });

  it("counts broken lines in a row as one block", () => {
    expect(
      read(AT_1, "One", "0:1 -> 0:2", "-->", "Lost", "x-->", AT_3, "Three"),
    ).toEqual({
      texts: ["One", "Three"],
      skipped: { count: 1, firstLine: 3 },
    });
  });

  it("counts every broken block and gives the line of the first", () => {
    expect(read(AT_1, "One", "-->", AT_3, "Three", "-->", "Lost")).toEqual({
      texts: ["One", "Three"],
      skipped: { count: 2, firstLine: 3 },
    });
  });
});

describe("SRT lines before the first timing line", () => {
  it.each([
    ["a block number", ["1"]],
    ["a block number among blank lines", ["", "7", " ", ""]],
    ["blank lines", ["", "\t"]],
    ["a line of only tags before a block number", ["<i></i>", "1"]],
    ["an override block before a block number", ["{\\an8}", "1"]],
  ])("counts nothing for %s", (_name, preamble) => {
    expect(read(...preamble, AT_1, "One")).toEqual({
      texts: ["One"],
      skipped: null,
    });
  });

  it("counts other lines as one block, at the first of them", () => {
    expect(read("", "Title", "", "by someone", "1", AT_1, "One")).toEqual({
      texts: ["One"],
      skipped: { count: 1, firstLine: 2 },
    });
  });

  it("gives the line of the first line with text, after a line of only tags", () => {
    expect(read("<i></i>", "junk", AT_1, "One")).toEqual({
      texts: ["One"],
      skipped: { count: 1, firstLine: 2 },
    });
  });

  it("takes only the last digits for the block number", () => {
    expect(read("1", "2", AT_1, "One")).toEqual({
      texts: ["One"],
      skipped: { count: 1, firstLine: 1 },
    });
  });

  it("counts them apart from a broken block that follows", () => {
    expect(read("Title", "1", "-->", "Lost", AT_1, "One")).toEqual({
      texts: ["One"],
      skipped: { count: 2, firstLine: 1 },
    });
  });

  it.each([["Hello"], ["123"]])(
    "counts %j in a file without any timing line",
    (line) => {
      expect(read("", line)).toEqual({
        texts: [],
        skipped: { count: 1, firstLine: 2 },
      });
    },
  );

  it.each([[""], [" \r\n\r\n\t"]])("finds nothing in %j", (text) => {
    expect(srt.parse(text)).toEqual({ cues: [], skipped: null });
  });
});
