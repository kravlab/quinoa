import { describe, expect, it } from "vitest";
import { cuesOf, run, runsOf } from "./testing/runs.ts";

const italic = { italic: true };

describe("SRT lines that are empty without their tags", () => {
  it("drops them like blank ones, applying their tags", () => {
    expect(runsOf("<i>", "Hello", "</i>")).toEqual([run("Hello", italic)]);
  });

  it.each(["<i></i>", "<s>", "{\\an8}", "<i> \u00a0 </i>", "</br>"])(
    "drops %j between two lines",
    (line) => {
      expect(runsOf("One", line, "Two")).toEqual([run("One\nTwo")]);
    },
  );

  it.each([
    ["<br>", "One\n\n\nTwo"],
    ["\\N", "One\n\n\nTwo"],
    ["<i>\\n</i>", "One\n\n\nTwo"],
    ["&nbsp;", "One\n\u00a0\nTwo"],
  ])("keeps the line %j, which is not empty", (line, text) => {
    const runs = runsOf("One", line, "Two");

    expect(runs.map((part) => part.text).join("")).toBe(text);
  });

  it("keeps a break at the end of a line as written", () => {
    expect(runsOf("One<br>", "Two")).toEqual([run("One\n\nTwo")]);
  });

  it("does not count them as text after a block number", () => {
    expect(cuesOf(["One", "2", "<i></i>"], ["Two"])).toEqual([
      [run("One")],
      [run("Two")],
    ]);
  });

  it("does not count them beside the only text line of a Cue", () => {
    expect(cuesOf(["<i>", "42", "</i>"], ["Two"])).toEqual([
      [run("42", italic)],
      [run("Two")],
    ]);
  });
});

describe("SRT Cues without text", () => {
  it.each([
    "<i></i>",
    "{\\an8}",
    "&nbsp; &#160;\\h",
    "<br>",
    "\\N",
    "<font color=red> </font>",
  ])("drops a Cue of %j", (line) => {
    expect(cuesOf([line], ["Two"])).toEqual([[run("Two")]]);
  });
});
