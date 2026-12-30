// How a Cue is split into clickable Words (POP-1 to POP-5, POP-20).
import { describe, expect, it } from "vitest";
import type { Cue, StyledRun } from "./model.ts";
import { cueText, splitWords } from "./words.ts";

/** A run without any style, unless `style` gives one. */
const run = (text: string, style: Partial<StyledRun> = {}): StyledRun => ({
  text,
  italic: false,
  bold: false,
  underline: false,
  colour: null,
  ...style,
});

/** A Cue of these runs: its times do not matter here. */
const cueOf = (...runs: StyledRun[]): Cue => ({
  startMs: 0,
  endMs: 1000,
  runs,
});

describe("cueText", () => {
  it("joins the text of all runs, keeping line breaks", () => {
    const cue = cueOf(
      run("Good "),
      run("morning", { italic: true }),
      run("\nsir"),
    );

    expect(cueText(cue)).toBe("Good morning\nsir");
  });
});

/** The clickable Words of a one-run Cue. */
const words = (text: string): string[] =>
  splitWords(cueOf(run(text))).flatMap(({ word }) => (word ? [word.text] : []));

describe("splitWords", () => {
  it("parts a Cue into Words and the punctuation and spaces between them (POP-1)", () => {
    expect(splitWords(cueOf(run("Hello, big world!")))).toEqual([
      { word: { text: "Hello", start: 0 }, runs: [run("Hello")] },
      { word: null, runs: [run(", ")] },
      { word: { text: "big", start: 7 }, runs: [run("big")] },
      { word: null, runs: [run(" ")] },
      { word: { text: "world", start: 11 }, runs: [run("world")] },
      { word: null, runs: [run("!")] },
    ]);
  });

  it("keeps a Word that mixes digits and letters whole (POP-4)", () => {
    expect(words("the 4th mp3")).toEqual(["the", "4th", "mp3"]);
  });

  it("keeps combining marks in the Word, also after a digit (POP-20)", () => {
    // "cafe" with U+0301, a digit with U+20E3, and a mark with no Word before it.
    expect(words("cafe\u0301 1\u20e3 \u0301a")).toEqual([
      "cafe\u0301",
      "1\u20e3",
      "a",
    ]);
  });

  it("does not make a Word of digits alone clickable (POP-4)", () => {
    expect(splitWords(cueOf(run("In 1999, we")))).toEqual([
      { word: { text: "In", start: 0 }, runs: [run("In")] },
      { word: null, runs: [run(" 1999, ")] },
      { word: { text: "we", start: 9 }, runs: [run("we")] },
    ]);
  });

  it.each(["don't", "mother-in-law"])("keeps %s whole (POP-1)", (word) => {
    expect(words(word)).toEqual([word]);
  });

  // The variants of DICT-10.
  it.each([..."\u2019\u2018\u02bc\u00b4\u0060\u2032\uff07"])(
    "keeps a Word whole across the apostrophe %s (POP-1)",
    (apostrophe) => {
      expect(words(`don${apostrophe}t`)).toEqual([`don${apostrophe}t`]);
    },
  );

  it.each([..."\u2010\u2011\u2012\u2013\u2212\ufe63\uff0d"])(
    "keeps a Word whole across the hyphen %s (POP-1)",
    (hyphen) => {
      expect(words(`e${hyphen}mail`)).toEqual([`e${hyphen}mail`]);
    },
  );

  // ZWNJ and ZWJ.
  it.each(["\u200c", "\u200d"])(
    "keeps a Word whole across the joining control %j (POP-20)",
    (control) => {
      expect(words(`ab${control}cd`)).toEqual([`ab${control}cd`]);
    },
  );

  it("keeps a Word of several style runs as one part, each piece in its style (POP-3)", () => {
    const italic = { italic: true };
    const red = { colour: "#ff0000" };
    const cue = cueOf(
      run("An un"),
      run("break", italic),
      run(""),
      run("able cup", red),
    );

    expect(splitWords(cue)).toEqual([
      { word: { text: "An", start: 0 }, runs: [run("An")] },
      { word: null, runs: [run(" ")] },
      {
        word: { text: "unbreakable", start: 3 },
        runs: [run("un"), run("break", italic), run("able", red)],
      },
      { word: null, runs: [run(" ", red)] },
      { word: { text: "cup", start: 15 }, runs: [run("cup", red)] },
    ]);
  });

  it.each([
    { what: "an em dash", text: "yes\u2014no", split: ["yes", "no"] },
    { what: "a line break", text: "yes\nno", split: ["yes", "no"] },
    {
      what: "a hyphen at the end of a line",
      text: "won-\nderful",
      split: ["won", "derful"],
    },
    { what: "a no-break space", text: "10\u00a0km", split: ["km"] },
    { what: "a soft hyphen", text: "won\u00adder", split: ["won", "der"] },
    {
      what: "direction marks",
      text: "\u200eyes\u200fno\u202b",
      split: ["yes", "no"],
    },
    { what: "two hyphens", text: "well--known", split: ["well", "known"] },
    { what: "quotes around it", text: "'hello'", split: ["hello"] },
    { what: "hyphens at its edges", text: "-pre- -", split: ["pre"] },
  ])("parts Words at $what (POP-1, POP-2)", ({ text, split }) => {
    expect(words(text)).toEqual(split);
  });

  it("does not segment text written without spaces (POP-5)", () => {
    expect(words("我们今天看电影。")).toEqual(["我们今天看电影"]);
  });

  it("makes a Word of digits with a hyphen between them clickable (POP-4)", () => {
    expect(words("pages 10-20")).toEqual(["pages", "10-20"]);
  });

  it("counts where a Word starts in UTF-16 units, past astral letters too", () => {
    // U+1D51E and U+1D51F take two units each.
    const found = splitWords(cueOf(run("\u{1d51e}\u{1d51f} ok"))).flatMap(
      ({ word }) => (word ? [word] : []),
    );

    expect(found).toEqual([
      { text: "\u{1d51e}\u{1d51f}", start: 0 },
      { text: "ok", start: 5 },
    ]);
  });

  it("has no parts for a Cue without text", () => {
    expect(splitWords(cueOf())).toEqual([]);
    expect(splitWords(cueOf(run("")))).toEqual([]);
  });
});
