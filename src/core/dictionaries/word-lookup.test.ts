// How a Word is searched for in one dictionary: the steps and the order of what
// they find (DICT-14 to DICT-19).
import { describe, expect, it } from "vitest";
import { FakeDictionaryFile } from "../testing/fake-dictionary-file.ts";
import type { TermKind } from "./dictionary-store.ts";
import { normalizeKey } from "./key-normalizer.ts";
import { lookUpWord } from "./word-lookup.ts";

/** An article under its Headword, with the other terms that lead to it. */
interface Entry {
  readonly headword: string;
  readonly synonyms?: readonly string[];
  readonly forms?: readonly string[];
}

/** An entry that only its Headword leads to. */
const entry = (headword: string): Entry => ({ headword });

/**
 * Looks `text` up in a dictionary of these entries. Gives the Headwords it found
 * and the keys it asked for, each as "primary run".
 */
async function lookUp(text: string, entries: readonly Entry[]) {
  const file = new FakeDictionaryFile();
  for (const { headword, synonyms = [], forms = [] } of entries) {
    const article = file.addArticle({
      headword,
      contentType: "m",
      body: new Uint8Array(),
    });
    /** Adds the words as terms of the article. */
    const add = (kind: TermKind, words: readonly string[]) => {
      for (const word of words) {
        file.addTerm({ article, kind, keys: normalizeKey(word) });
      }
    };
    add("headword", [headword]);
    add("synonym", synonyms);
    add("form", forms);
  }
  const asked: string[] = [];
  const articles = await lookUpWord(text, (by, key) => {
    asked.push(`${by} ${key}`);
    return Promise.resolve(file.find(by, key));
  });
  return { found: articles.map(({ headword }) => headword), asked };
}

describe("lookUpWord() by the keys", () => {
  it("puts the identical Headword first, then Headwords, synonyms, forms (DICT-15)", async () => {
    const { found } = await lookUp("Polish", [
      { headword: "form 1", forms: ["polish"] },
      { headword: "synonym 1", synonyms: ["Polish"] },
      entry("polish"),
      { headword: "form 2", forms: ["polish"] },
      entry("POLISH"),
      { headword: "synonym 2", synonyms: ["polish"] },
      entry("Polish"),
    ]);

    expect(found).toEqual([
      "Polish",
      "polish",
      "POLISH",
      "synonym 1",
      "synonym 2",
      "form 1",
      "form 2",
    ]);
  });

  it.each([
    { text: "caf\u00e9", has: "Cafe", keys: ["caf\u00e9", "cafe"] },
    // Both keys are equal, but the Headword has only its secondary one.
    { text: "cafe", has: "caf\u00e9", keys: ["cafe", "cafe"] },
  ])(
    "tries the secondary key when the primary one misses: $text (DICT-16)",
    async ({ text, has, keys: [primary, secondary] }) => {
      const { found, asked } = await lookUp(text, [entry(has)]);

      expect(found).toEqual([has]);
      expect(asked).toEqual([`primary ${primary}`, `secondary ${secondary}`]);
    },
  );

  it("leaves the secondary key alone when the primary one hits (DICT-14)", async () => {
    const { found, asked } = await lookUp("caf\u00e9", [
      entry("cafe"),
      entry("caf\u00e9"),
    ]);

    expect(found).toEqual(["caf\u00e9"]);
    expect(asked).toEqual(["primary caf\u00e9"]);
  });

  it("asks for no empty key", async () => {
    const { found, asked } = await lookUp("...", [entry("?!")]);

    expect(found).toEqual([]);
    expect(asked).toEqual([]);
  });
});

describe("lookUpWord() by the parts between apostrophes (DICT-17)", () => {
  it.each([
    ["apostrophe", "\u0027"],
    ["right single quotation mark", "\u2019"],
    ["left single quotation mark", "\u2018"],
    ["modifier letter apostrophe", "\u02bc"],
    ["acute accent", "\u00b4"],
    ["grave accent", "\u0060"],
    ["prime", "\u2032"],
    ["fullwidth apostrophe", "\uff07"],
  ])("shows every part found at the %s, last first", async (_, apostrophe) => {
    const { found } = await lookUp(`dell${apostrophe}arte`, [
      entry("dell"),
      entry("arte"),
    ]);

    expect(found).toEqual(["arte", "dell"]);
  });

  it("leaves out parts of fewer than 2 letters", async () => {
    const { found, asked } = await lookUp("l'eau's1'90", [
      entry("l"),
      entry("eau"),
      entry("s1"),
      entry("90"),
    ]);

    expect(found).toEqual(["eau"]);
    expect(asked).toEqual([
      "primary l'eau's1'90",
      "secondary l'eau's1'90",
      "primary eau",
    ]);
  });

  it("looks up parts with the same primary key once", async () => {
    const { found, asked } = await lookUp("Yum'yum'YUM", [entry("yum")]);

    expect(found).toEqual(["yum"]);
    expect(asked).toEqual([
      "primary yum'yum'yum",
      "secondary yum'yum'yum",
      "primary yum",
    ]);
  });
});

describe("lookUpWord() without the hyphens and by the parts between them (DICT-18)", () => {
  it.each([
    ["hyphen-minus", "\u002d"],
    ["hyphen", "\u2010"],
    ["non-breaking hyphen", "\u2011"],
    ["figure dash", "\u2012"],
    ["en dash", "\u2013"],
    ["minus sign", "\u2212"],
    ["small hyphen-minus", "\ufe63"],
    ["fullwidth hyphen-minus", "\uff0d"],
  ])("shows only the text without the %s when it is found", async (_, mark) => {
    const { found } = await lookUp(`Sun${mark}flo${mark}wer`, [
      entry("sun"),
      entry("sunflower"),
      entry("Sunflower"),
    ]);

    expect(found).toEqual(["Sunflower", "sunflower"]);
  });

  it("shows every part found otherwise, in text order", async () => {
    const { found, asked } = await lookUp("Mother-in-x-law-Mother", [
      entry("law"),
      entry("mother"),
      entry("x"),
    ]);

    expect(found).toEqual(["mother", "law"]);
    expect(asked).toEqual([
      "primary mother-in-x-law-mother",
      "secondary mother-in-x-law-mother",
      "primary motherinxlawmother",
      "secondary motherinxlawmother",
      "primary mother",
      "primary in",
      "secondary in",
      "primary law",
    ]);
  });
});

describe("lookUpWord() by all steps (DICT-14)", () => {
  it.each([
    // "in" and the lone "s" are not among them.
    { text: "mother-in-law's", found: ["mother", "law"] },
    { text: "law's-mother", found: ["mother", "law"] },
    { text: "e-mail's", found: ["email"] },
    { text: "dell'e-mail", found: ["email", "dell"] },
  ])("searches for each part of $text by all of them", async (expected) => {
    const { found } = await lookUp(expected.text, [
      entry("dell"),
      entry("email"),
      entry("law"),
      entry("mail"),
      entry("mother"),
    ]);

    expect(found).toEqual(expected.found);
  });

  it.each(["quinoa", "aa'bb-cc", "ran", "runs", "icecream"])(
    "finds nothing for %s, which no key leads to (DICT-19)",
    async (text) => {
      const { found } = await lookUp(text, [entry("run"), entry("ice cream")]);

      expect(found).toEqual([]);
    },
  );
});
