// Which forms the rules of an .aff make of an entry (DICT-21), one test for each
// feature, over files written for this project.
import { describe, expect, it } from "vitest";
import { hunspellFiles } from "../../testing/hunspell-files.ts";

const { open, formsIn, formsOf } = hunspellFiles({
  encode: (text) => new TextEncoder().encode(text),
  decoder: (label) => new TextDecoder(label),
});

describe("the forms of an entry", () => {
  it("come from the suffix rules whose condition the word meets", async () => {
    const aff = `
SFX A Y 3
SFX A y ies [^aeiou]y
SFX A 0 s   [aeiou]y
SFX A 0 s   [^y]
`;

    expect(await formsOf(aff, "berry/A")).toEqual(["berries"]);
    expect(await formsOf(aff, "tray/A")).toEqual(["trays"]);
    expect(await formsOf(aff, "plum/A")).toEqual(["plums"]);
  });

  it("come from the prefix rules whose condition the word meets", async () => {
    const aff = `
PFX B Y 2
PFX B 0 un [^e]
PFX B e de ev
`;

    expect(await formsOf(aff, "tie/B")).toEqual(["untie"]);
    expect(await formsOf(aff, "evolve/B")).toEqual(["devolve"]);
    expect(await formsOf(aff, "eat/B")).toEqual([]);
  });

  it("have a prefix and a suffix when both rules say Y", async () => {
    const aff = `
SFX A Y 1
SFX A 0 s .
SFX N N 1
SFX N 0 ed .
PFX B Y 1
PFX B 0 re .
PFX M N 1
PFX M 0 over .
`;

    expect(await formsOf(aff, "load/ANBM")).toEqual([
      "loads",
      "reloads",
      "loaded",
      "reload",
      "overload",
    ]);
  });

  it("have a second suffix, but no third, that the first one allows", async () => {
    const aff = `
SFX A Y 1
SFX A 0 er/S .
SFX S Y 1
SFX S 0 s/A  .
PFX B Y 1
PFX B 0 pre  .
`;

    expect(await formsOf(aff, "load/AB")).toEqual([
      "loader",
      "preloader",
      "loaders",
      "preloaders",
      "preload",
    ]);
  });

  it("have a prefix that only their suffix allows", async () => {
    const aff = `
SFX A Y 1
SFX A 0 able/BS .
SFX S Y 1
SFX S 0 s .
PFX B Y 1
PFX B 0 un .
`;

    expect(await formsOf(aff, "read/A")).toEqual([
      "readable",
      "unreadable",
      "readables",
      "unreadables",
    ]);
  });

  it("have a suffix that only their prefix allows", async () => {
    const aff = `
PFX B Y 1
PFX B 0 be/DN .
SFX D Y 1
SFX D 0 ed .
SFX N N 1
SFX N 0 ing .
`;

    expect(await formsOf(aff, "friend/B")).toEqual(["befriend", "befriended"]);
  });

  it("have a prefix that takes the word only with the suffix it allows", async () => {
    const aff = `
PFX P Y 2
PFX P 0 re/S abc
PFX P 0 un/S .
SFX S Y 1
SFX S 0 c .
`;

    expect(await formsOf(aff, "ab/P")).toEqual(["reabc", "unab", "unabc"]);
  });

  it("have a suffix that takes the word only with the prefix it allows, with COMPLEXPREFIXES", async () => {
    const aff = `
COMPLEXPREFIXES
SFX S Y 2
SFX S 0 er/P cab
SFX S 0 ed/P .
PFX P Y 1
PFX P 0 c .
`;

    expect(await formsOf(aff, "ab/S")).toEqual(["caber", "abed", "cabed"]);
  });

  it("have two prefixes and one suffix with COMPLEXPREFIXES", async () => {
    const aff = `
PFX B Y 1
PFX B 0 re/C .
PFX C Y 1
PFX C 0 un   .
SFX A Y 1
SFX A 0 er/S .
SFX S Y 1
SFX S 0 s    .
`;

    expect(await formsOf(`COMPLEXPREFIXES\n${aff}`, "seal/BA")).toEqual([
      "reseal",
      "resealer",
      "unreseal",
      "unresealer",
      "sealer",
    ]);
    expect(await formsOf(aff, "seal/BA")).toEqual([
      "reseal",
      "sealer",
      "resealer",
      "sealers",
      "resealers",
    ]);
  });

  it("need the word to have what the rule takes off", async () => {
    const aff = `
SFX A Y 1
SFX A y ies .
PFX B Y 1
PFX B e i   .
`;

    expect(await formsOf(aff, "eddy/AB")).toEqual(["eddies", "iddies", "iddy"]);
    expect(await formsOf(aff, "plum/AB")).toEqual([]);
  });

  it("are never the word itself, and come again from another rule", async () => {
    const aff = `
SFX A Y 2
SFX A 0 s .
SFX A 0 0 .
SFX S Y 2
SFX S 0 s .
SFX S 0 z .
`;

    expect(await formsOf(aff, "mint/ASQ")).toEqual(["mints", "mints", "mintz"]);
  });

  it("are made only as far as they are asked for", () => {
    // All forms of this entry are far more than any memory holds.
    const rules = Array.from({ length: 5_000 }, (_, n) => `SFX A 0 ${n}-/A .`);
    const affixes = open(["SFX A Y 5000", ...rules].join("\n"));

    const [first, second, third] = formsIn(affixes, {
      word: "x",
      flags: ["A"],
    });

    expect([first, second, third]).toEqual(["x0-", "x0-0-", "x0-1-"]);
  });

  it("come from every table of their flag, of both kinds", async () => {
    const aff = `
SFX A Y 1
SFX A 0 s .
PFX A Y 1
PFX A 0 re .
SFX A N 1
SFX A 0 ed .
`;

    expect(await formsOf(aff, "seat/A")).toEqual([
      "seats",
      "reseats",
      "seated",
      "reseat",
    ]);
  });

  it("read a condition character by character", async () => {
    const aff = `
SET UTF-8
SFX A Y 4
SFX A 0 1 [x-z]
SFX A 0 2 .[𝄞é]
SFX A 0 3 a+(b
SFX A 0 4 [^𝄞*]..$
`;

    expect(await formsOf(aff, "my/A")).toEqual([]);
    expect(await formsOf(aff, "m-/A")).toEqual(["m-1"]);
    expect(await formsOf(aff, "é𝄞/A")).toEqual(["é𝄞2"]);
    expect(await formsOf(aff, "a+(b/A")).toEqual(["a+(b3"]);
    expect(await formsOf(aff, "aab/A")).toEqual([]);
    expect(await formsOf(aff, "𝄞ab$/A")).toEqual([]);
    expect(await formsOf(aff, "éab$/A")).toEqual(["éab$4"]);
  });
});
