// The content type and the body of a StarDict article (DICT-5): whatever way the
// dictionary writes its types, both come as with a sametypesequence.
import { describe, expect, it } from "vitest";
import {
  idxRecord,
  readStarDict,
  starDictFiles,
  uint32,
} from "../../testing/stardict-files.ts";

/** The one article of a dictionary; null for articles that name their types. */
async function articleOf(sametypesequence: string | null, dict: string) {
  const [article] = await readStarDict(
    starDictFiles({
      ifo: { sametypesequence },
      idx: idxRecord("ab", 0, dict.length),
      dict,
    }),
  );
  return [article?.contentType, article?.body];
}

describe("an article of stardict that names its types", () => {
  it.each([
    { what: "one text", dict: "mxyz\0", type: "m", body: "xyz" },
    {
      what: "several texts",
      dict: "tab\0mxyz\0",
      type: "tm",
      body: "ab\0xyz",
    },
    {
      what: "a sized field between texts",
      dict: `tab\0W${uint32(3)}\0x\0mz\0`,
      type: "tWm",
      body: `ab\0${uint32(3)}\0x\0z`,
    },
    {
      what: "a sized field at the end",
      dict: `tab\0W${uint32(3)}\0x\0`,
      type: "tW",
      body: "ab\0\0x\0",
    },
    {
      what: "a last text without its zero byte",
      dict: "tab\0mxyz",
      type: "tm",
      body: "ab\0xyz",
    },
    { what: "an empty last text", dict: "tab\0m\0", type: "tm", body: "ab\0" },
    { what: "no fields at all", dict: "", type: "", body: "" },
  ])("loses them for $what", async ({ dict, type, body }) => {
    expect(await articleOf(null, dict)).toEqual([type, body]);
  });

  it.each([
    { what: "a size beyond it", dict: `W${uint32(4)}xyz` },
    { what: "a size that is cut off", dict: "W\0\0\0" },
    { what: "a type that is no letter", dict: "mab\0\x01cd" },
  ])("is damaged with $what", async ({ dict }) => {
    await expect(articleOf(null, dict)).rejects.toMatchObject({
      name: "ImportFailure",
      reason: "damaged",
    });
  });
});

describe("an article of stardict with a sametypesequence", () => {
  it.each([
    { types: "tm", dict: "ab\0xyz" },
    { types: "W", dict: "\0\x01x" },
    { types: "tWm", dict: `ab\0${uint32(2)}\0xyz` },
    { types: "tm", dict: "ab\0" },
  ])("stays as it is for $types", async ({ types, dict }) => {
    expect(await articleOf(types, dict)).toEqual([types, dict]);
  });

  it.each([
    { types: "tm", dict: "ab", has: "t" },
    { types: "tmg", dict: "ab\0", has: "tm" },
    { types: "tm", dict: "", has: "t" },
    { types: "mWm", dict: "abc\0", has: "m" },
    { types: "Wm", dict: "", has: "" },
  ])(
    "has only the types it has fields for: $has of $types",
    async ({ types, dict, has }) => {
      expect(await articleOf(types, dict)).toEqual([has, dict]);
    },
  );

  it.each([
    { what: "a size beyond it", dict: `${uint32(4)}xyz` },
    { what: "a size that is cut off", dict: "\0\0\0" },
  ])("is damaged with $what", async ({ dict }) => {
    await expect(articleOf("Wm", dict)).rejects.toMatchObject({
      name: "ImportFailure",
      reason: "damaged",
    });
  });
});
