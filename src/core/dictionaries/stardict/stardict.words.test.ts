// The entries of the .idx and the synonyms of the .syn (DICT-5, DICT-8).
import { describe, expect, it } from "vitest";
import {
  idxRecord,
  readStarDict,
  starDictFiles,
  synRecord,
  uint32,
} from "../../testing/stardict-files.ts";

/** What a dictionary fails with that is not what its files say. */
const DAMAGED = { name: "ImportFailure", reason: "damaged" };

describe("the .idx of stardict", () => {
  const record = idxRecord("ab", 0, 3);

  it.each([
    { what: "ends inside its numbers", idx: record.slice(0, -1) },
    { what: "ends inside its last word", idx: `${record}cd` },
    { what: "has more entries than wordcount", idx: record + record },
    { what: "has fewer entries than wordcount", idx: "" },
    { what: "is longer than idxfilesize", idx: record, idxfilesize: "10" },
    { what: "is shorter than idxfilesize", idx: record, idxfilesize: "12" },
  ])("is damaged when it $what", async ({ idx, idxfilesize }) => {
    const files = starDictFiles({
      ifo: { idxfilesize: idxfilesize ?? `${idx.length}` },
      idx,
    });

    await expect(readStarDict(files)).rejects.toMatchObject(DAMAGED);
  });

  /** An entry "ab" of 3 bytes at an offset of 64 bits, given in halves. */
  const wide = (high: number, low: number) =>
    `ab\0${uint32(high)}${uint32(low)}${uint32(3)}`;

  it("has offsets of 64 bits when version 3.0.0 says so", async () => {
    const files = starDictFiles({
      ifo: { version: "3.0.0", idxoffsetbits: "64" },
      idx: wide(0, 1),
      dict: "-xyz",
    });

    expect(await readStarDict(files)).toMatchObject([{ body: "xyz" }]);
  });

  it.each<Record<string, string>>([
    { version: "2.4.2", idxoffsetbits: "64" },
    { version: "3.0.0", idxoffsetbits: "32" },
    { version: "3.0.0" },
  ])("has offsets of 32 bits for %o", async (ifo) => {
    expect(await readStarDict(starDictFiles({ ifo }))).toMatchObject([
      { body: "xyz" },
    ]);
  });

  // The last is 2^53, from which on a number is not exact.
  it.each([1, 0x200000])(
    "is damaged with an offset of %i * 2^32",
    async (high) => {
      const files = starDictFiles({
        ifo: { version: "3.0.0", idxoffsetbits: "64" },
        idx: wide(high, 0),
      });

      await expect(readStarDict(files)).rejects.toMatchObject(DAMAGED);
    },
  );
});

describe("the .syn of stardict", () => {
  /** Two entries, "ab" and "cd", with these synonyms. */
  const filesWith = (syn: string, synwordcount: string | null = null) =>
    starDictFiles({
      ifo: { wordcount: "2", synwordcount },
      idx: idxRecord("ab", 0, 1) + idxRecord("cd", 1, 1),
      syn,
    });

  it("gives each entry its synonyms, in the order of the file", async () => {
    const syn =
      synRecord("z", 1) + synRecord("y", 0) + synRecord("caf\xc3\xa9", 1);

    expect(await readStarDict(filesWith(syn, "3"))).toMatchObject([
      { headword: "ab", synonyms: ["y"] },
      { headword: "cd", synonyms: ["z", "caf\u00e9"] },
    ]);
  });

  it("may be missing from the files, although the .ifo counts it", async () => {
    const files = starDictFiles({ ifo: { synwordcount: "2" } });

    expect(await readStarDict(files)).toMatchObject([
      { headword: "ab", synonyms: [] },
    ]);
  });

  it.each([
    { what: "names an entry that is not there", syn: synRecord("z", 2) },
    { what: "ends inside its number", syn: synRecord("z", 0).slice(0, -1) },
    { what: "ends inside a word", syn: "z" },
    {
      what: "has not synwordcount records",
      syn: synRecord("z", 0),
      synwordcount: "2",
    },
    {
      what: "has a synwordcount that is no number",
      syn: synRecord("z", 0),
      synwordcount: "one",
    },
  ])("is damaged when it $what", async ({ syn, synwordcount }) => {
    await expect(
      readStarDict(filesWith(syn, synwordcount)),
    ).rejects.toMatchObject(DAMAGED);
  });
});
