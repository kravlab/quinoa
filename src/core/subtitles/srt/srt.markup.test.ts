import { describe, expect, it } from "vitest";
import { srt } from "./srt.ts";
import { cuesOf, run, runsOf } from "./testing/runs.ts";

const italic = { italic: true };

describe("SRT italic, bold and underline", () => {
  it.each([
    ["i", { italic: true }],
    ["b", { bold: true }],
    ["u", { underline: true }],
  ])("sets the style from <%s> to its closing tag", (name, style) => {
    const upper = name.toUpperCase();

    expect(runsOf(`a <${name}>b</${name}> c <${upper}>d</${upper}>`)).toEqual([
      run("a "),
      run("b", style),
      run(" c "),
      run("d", style),
    ]);
  });

  it("combines properties and tolerates mis-nesting", () => {
    expect(runsOf("<i>a<b>b</i>c</b>d")).toEqual([
      run("a", italic),
      run("b", { italic: true, bold: true }),
      run("c", { bold: true }),
      run("d"),
    ]);
  });

  it("counts each property: on while more tags opened than closed", () => {
    expect(runsOf("<i><i>a</i>b</i>c")).toEqual([run("ab", italic), run("c")]);
  });

  it("ignores an extra closing tag", () => {
    expect(runsOf("a</i></b></u><i>b</i>")).toEqual([
      run("a"),
      run("b", italic),
    ]);
  });

  it("carries a style across line breaks and ends it with the Cue", () => {
    expect(cuesOf(["<i>a", "b"], ["c"])).toEqual([
      [run("a\nb", italic)],
      [run("c")],
    ]);
  });

  it("merges neighbouring runs of one style and leaves out empty ones", () => {
    expect(runsOf("<i>a</i><b></b><i>b</i>")).toEqual([run("ab", italic)]);
  });
});

describe("SRT duplicate Cues of styled text", () => {
  const at = "0:0:1,0 --> 0:0:2,0";
  /** How many Cues come of these texts, all shown at the same time. */
  const linesOf = (...texts: string[]) =>
    srt.parse(texts.map((text) => `${at}\n${text}`).join("\n")).cues.length;

  it.each([
    ["<i>ab</i>", "<i>a</i><i>b</i>"],
    ["<font color=red>a</font>", "<font color=#F00>a"],
    ["a&amp;b", "{\\an8}a&b"],
  ])("takes %j and %j for one Cue", (first, second) => {
    expect(linesOf(first, second)).toBe(1);
  });

  it.each(["<i>a</i>", "<b>a</b>", "<u>a</u>", "<font color=red>a</font>"])(
    "keeps %j beside the same text without style",
    (styled) => {
      expect(linesOf("a", styled)).toBe(2);
    },
  );
});
