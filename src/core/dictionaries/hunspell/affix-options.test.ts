// How flags and options with a meaning of their own limit the forms (DICT-21), one
// test for each, over files written for this project.
import { describe, expect, it } from "vitest";
import { hunspellFiles } from "../../testing/hunspell-files.ts";

const { formsOf } = hunspellFiles({
  encode: (text) => new TextEncoder().encode(text),
  decoder: (label) => new TextDecoder(label),
});

describe("the forms of an entry", () => {
  it("have an affix with CIRCUMFIX only opposite another one", async () => {
    const aff = `
CIRCUMFIX X
PFX B Y 2
PFX B 0 ge/X .
PFX B 0 un   .
SFX A Y 2
SFX A 0 t/X  .
SFX A 0 en   .
`;

    expect(await formsOf(aff, "spiel/AB")).toEqual([
      "gespielt",
      "spielen",
      "unspielen",
      "unspiel",
    ]);
  });

  it.each(["NEEDAFFIX", "PSEUDOROOT"])(
    "do not have only affixes with %s",
    async (option) => {
      const aff = `
${option} X
SFX A Y 1
SFX A 0 th/XS .
SFX S Y 2
SFX S 0 s     .
SFX S 0 e/X   .
PFX B Y 2
PFX B 0 re    .
PFX B 0 un/X  .
`;

      expect(await formsOf(aff, "bir/AB")).toEqual([
        "rebirth",
        "births",
        "rebirths",
        "unbirths",
        "rebirthe",
        "rebir",
      ]);
    },
  );

  it("never have an affix with ONLYINCOMPOUND", async () => {
    const aff = `
ONLYINCOMPOUND X
SFX A Y 2
SFX A 0 s/XS .
SFX A 0 n    .
SFX S Y 1
SFX S 0 e    .
PFX B Y 1
PFX B 0 ur/X .
`;

    expect(await formsOf(aff, "tag/AB")).toEqual(["tagn"]);
  });

  it("are none for a forbidden word and one only in compounds", async () => {
    const aff = `
FORBIDDENWORD F
ONLYINCOMPOUND C
NEEDAFFIX N
SFX A Y 1
SFX A 0 s .
`;

    expect(await formsOf(aff, "mug/AF")).toEqual([]);
    expect(await formsOf(aff, "mug/CA")).toEqual([]);
    expect(await formsOf(aff, "mug/NA")).toEqual(["mugs"]);
  });

  it("replace the whole word only with FULLSTRIP", async () => {
    const aff = `
SFX A Y 3
SFX A go  went go
SFX A o   ing  go
SFX A go  0    go
PFX B Y 1
PFX B go  gone go
`;

    expect(await formsOf(aff, "go/AB")).toEqual(["ging"]);
    expect(await formsOf(`FULLSTRIP\n${aff}`, "go/AB")).toEqual([
      "went",
      "ging",
      "gone",
    ]);
  });
});
