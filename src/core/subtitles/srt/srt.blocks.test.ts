import { describe, expect, it } from "vitest";
import { srt } from "./srt.ts";

const AT_1 = "00:00:01,000 --> 00:00:02,000";
const AT_3 = "00:00:03,000 --> 00:00:04,000";

/** The whole text of every Cue a file of these lines gives. */
const texts = (...lines: string[]) =>
  srt
    .parse(lines.join("\n"))
    .cues.map((cue) => cue.runs.map((run) => run.text).join(""));

describe("SRT blocks", () => {
  it.each([
    ["LF", "\n"],
    ["CRLF", "\r\n"],
    ["CR", "\r"],
  ])("splits lines ending in %s into Cues", (_name, end) => {
    const file = ["1", AT_1, "One", "Two", "", "2", AT_3, "Three", ""];

    expect(texts(file.join(end))).toEqual(["One\nTwo", "Three"]);
  });

  it("drops blank lines and goes on with the same Cue after them", () => {
    expect(texts(AT_1, "", "One", " \t\u00a0", "", "Two")).toEqual([
      "One\nTwo",
    ]);
  });

  it("trims every text line", () => {
    expect(texts(AT_1, "  One  ", "\tTwo\u00a0")).toEqual(["One\nTwo"]);
  });

  it("takes digits before a timing line for the next block number", () => {
    expect(texts("1", AT_1, "One", "", "2", "", " ", AT_3, "Two")).toEqual([
      "One",
      "Two",
    ]);
  });

  it("keeps digits that are the only text line of a Cue", () => {
    expect(texts(AT_1, "", "1999", "", AT_3, "Two")).toEqual(["1999", "Two"]);
  });

  it("removes one number line, keeping the digits before it", () => {
    expect(texts(AT_1, "1999", "2", AT_3, "Two")).toEqual(["1999", "Two"]);
  });

  it("keeps digits at the end of the file, which no timing line follows", () => {
    expect(texts(AT_1, "One", "2")).toEqual(["One\n2"]);
  });

  it("keeps digits that have other text on their line", () => {
    expect(texts(AT_1, "One", "2.", AT_3, "Two")).toEqual(["One\n2.", "Two"]);
  });
});
