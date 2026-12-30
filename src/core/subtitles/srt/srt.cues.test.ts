import { describe, expect, it } from "vitest";
import { srt } from "./srt.ts";

/** A timing line from one whole second of the first minute to another. */
const at = (start: number, end: number) => `0:0:${start},0 --> 0:0:${end},0`;

/** What a file of these lines gives: the text of each Cue, and what is left out. */
function read(...lines: string[]) {
  const { cues, skipped } = srt.parse(lines.join("\n"));
  return {
    texts: cues.map((cue) => cue.runs.map((run) => run.text).join("")),
    skipped,
  };
}

describe("SRT Cues that are left out", () => {
  it("skips and counts a block that ends before it starts", () => {
    expect(
      read(at(1, 2), "One", "2", at(5, 4), "Lost", "3", at(6, 7), "Two"),
    ).toEqual({
      texts: ["One", "Two"],
      skipped: { count: 1, firstLine: 4 },
    });
  });

  it("counts an end before the start also without text", () => {
    expect(read(at(5, 4))).toEqual({
      texts: [],
      skipped: { count: 1, firstLine: 1 },
    });
  });

  it("counts broken and backward blocks together, in file order", () => {
    expect(
      read(at(1, 2), "One", "-->", at(5, 4), "-->", at(6, 7), "Two"),
    ).toEqual({
      texts: ["One", "Two"],
      skipped: { count: 3, firstLine: 3 },
    });
  });

  it.each([
    ["ends when it starts", [at(5, 5), "Never shown"]],
    ["has no text", [at(5, 6)]],
    ["has only blank lines", [at(5, 6), "", " "]],
  ])("drops a Cue that %s, without counting it", (_flaw, block) => {
    expect(read(...block, at(8, 9), "One")).toEqual({
      texts: ["One"],
      skipped: null,
    });
  });
});

describe("SRT Cue order", () => {
  it("orders Cues by start time, equal starts in file order", () => {
    const file = [at(7, 8), "last", at(3, 9), "long", at(1, 2), "first"];

    expect(read(...file, at(3, 4), "short").texts).toEqual([
      "first",
      "long",
      "short",
      "last",
    ]);
  });

  it("drops a later Cue equal in start, end and text, without counting", () => {
    const file = [at(3, 4), "Same", at(3, 4), "Other", at(1, 2), "First"];

    expect(read(...file, at(3, 4), "Same")).toEqual({
      texts: ["First", "Same", "Other"],
      skipped: null,
    });
  });

  it.each([
    ["start", at(0, 4)],
    ["end", at(1, 5)],
  ])("keeps a Cue that differs in its %s", (_part, timing) => {
    expect(read(at(1, 4), "Same", timing, "Same").texts).toEqual([
      "Same",
      "Same",
    ]);
  });
});
