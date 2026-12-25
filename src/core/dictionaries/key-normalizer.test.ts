// The keys under which dictionaries are searched (DICT-10 to DICT-12).
import { describe, expect, it } from "vitest";
import { KEY_NORMALIZER_VERSION, normalizeKey } from "./key-normalizer.ts";

/** The primary key of a text. */
const primary = (text: string) => normalizeKey(text).primary;

describe("normalizeKey()", () => {
  it("is version 1 (DICT-10, DICT-13)", () => {
    expect(KEY_NORMALIZER_VERSION).toBe(1);
  });

  it("folds case, so that the sharp s meets ss (DICT-10)", () => {
    expect(["Stra\u00dfe", "STRASSE", "Strasse"].map(primary)).toEqual([
      "strasse",
      "strasse",
      "strasse",
    ]);
  });

  it("folds ligatures and full-width forms by NFKC (DICT-10)", () => {
    // The ligature U+FB01, full-width "hello" and a superscript two.
    expect(
      ["\ufb01ne", "\uff48\uff45\uff4c\uff4c\uff4f", "x\u00b2"].map(primary),
    ).toEqual(["fine", "hello", "x2"]);
  });

  it("composes again what folding took apart (DICT-10)", () => {
    // U+01F0 folds to j and a combining caron, which NFC joins again.
    expect(primary("\u01f0")).toBe("\u01f0");
  });

  // NFKC alone would make a space and a combining accent of U+00B4.
  it.each([
    ["apostrophe", "\u0027"],
    ["right single quotation mark", "\u2019"],
    ["left single quotation mark", "\u2018"],
    ["modifier letter apostrophe", "\u02bc"],
    ["acute accent", "\u00b4"],
    ["grave accent", "\u0060"],
    ["prime", "\u2032"],
    ["fullwidth apostrophe", "\uff07"],
  ])("writes the %s as the apostrophe (DICT-10)", (_, apostrophe) => {
    expect(primary(`O${apostrophe}clock`)).toBe("o'clock");
  });

  it.each([
    ["hyphen-minus", "\u002d"],
    ["hyphen", "\u2010"],
    ["non-breaking hyphen", "\u2011"],
    ["figure dash", "\u2012"],
    ["en dash", "\u2013"],
    ["minus sign", "\u2212"],
    ["small hyphen-minus", "\ufe63"],
    ["fullwidth hyphen-minus", "\uff0d"],
  ])("writes the %s as the hyphen-minus (DICT-10)", (_, hyphen) => {
    expect(primary(`e${hyphen}mail`)).toBe("e-mail");
  });

  it("leaves the em dash, which is not a hyphen (DICT-10)", () => {
    expect(primary("yes\u2014no")).toBe("yes\u2014no");
  });

  it("removes the soft hyphen (DICT-10)", () => {
    expect(primary("co\u00adoperate")).toBe("cooperate");
  });

  it("removes every period (DICT-10)", () => {
    // The last has the full-width full stop U+FF0E.
    expect(["Mr.", "e.g.", "a.m\uff0e"].map(primary)).toEqual([
      "mr",
      "eg",
      "am",
    ]);
  });

  it("removes other punctuation at either edge only (DICT-10)", () => {
    expect(
      [
        "run!",
        "\u00bfqu\u00e9?",
        '"so";',
        "\u2019tis",
        "-ing\u2026",
        "don't!",
        "mother-in-law,",
        "yes,no",
      ].map(primary),
    ).toEqual([
      "run",
      "qu\u00e9",
      "so",
      "tis",
      "ing",
      "don't",
      "mother-in-law",
      "yes,no",
    ]);
  });

  it("keeps parentheses, also at an edge (DICT-10)", () => {
    expect(
      ["(to) run", "run (away)", '"(to) run"', "(run)!"].map(primary),
    ).toEqual(["(to) run", "run (away)", "(to) run", "(run)"]);
  });

  it.each([
    ["caf\u00e9", "caf\u00e9", "cafe"],
    ["cafe", "cafe", "cafe"],
    ["\u0451\u0436", "\u0451\u0436", "\u0435\u0436"],
    // Short i keeps its breve in the primary key, apart from the plain i.
    ["\u043c\u043e\u0439", "\u043c\u043e\u0439", "\u043c\u043e\u0438"],
    // A stress mark, which composes with no Cyrillic letter.
    [
      "\u043c\u043e\u043b\u043e\u0301\u043a\u043e",
      "\u043c\u043e\u043b\u043e\u0301\u043a\u043e",
      "\u043c\u043e\u043b\u043e\u043a\u043e",
    ],
    // Neither letter decomposes.
    ["\u0142\u00f8", "\u0142\u00f8", "\u0142\u00f8"],
    // Hangul decomposes too and holds no mark: it is composed again.
    ["\ud55c", "\ud55c", "\ud55c"],
  ])(
    "takes the marks off the secondary key of %s (DICT-11)",
    (text, ...keys) => {
      const { primary, secondary } = normalizeKey(text);
      expect([primary, secondary]).toEqual(keys);
    },
  );

  // French writes a no-break space before "!", which NFKC makes a space.
  it("keeps spaces, also one that removed punctuation leaves last (DICT-10)", () => {
    expect(["ice cream", "Bonjour\u00a0!"].map(primary)).toEqual([
      "ice cream",
      "bonjour ",
    ]);
  });

  it("gives empty keys for nothing but punctuation (DICT-10)", () => {
    expect(normalizeKey("...\u2019?!\u2014")).toEqual({
      primary: "",
      secondary: "",
    });
  });

  // One function for every language (DICT-12), so no Turkish rules.
  it("keeps the Turkish dotless i apart from the dotted capital (DICT-10)", () => {
    expect(["\u0130", "I", "\u0131"].map(normalizeKey)).toEqual([
      { primary: "i\u0307", secondary: "i" },
      { primary: "i", secondary: "i" },
      { primary: "\u0131", secondary: "\u0131" },
    ]);
  });

  it("folds a word of Greek capitals, sigma at both ends (DICT-10)", () => {
    // "ΣΊΣΥΦΟΣ" gives "σίσυφοσ" and, without the accent, "σισυφοσ".
    expect(normalizeKey("\u03a3\u038a\u03a3\u03a5\u03a6\u039f\u03a3")).toEqual({
      primary: "\u03c3\u03af\u03c3\u03c5\u03c6\u03bf\u03c3",
      secondary: "\u03c3\u03b9\u03c3\u03c5\u03c6\u03bf\u03c3",
    });
  });
});
