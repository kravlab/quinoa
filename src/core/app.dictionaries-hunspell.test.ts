// The Hunspell files of a pick and the inflected forms that they make, through
// the app (DICT-26, DICT-30).
import { describe, expect, it } from "vitest";
import type { PickedFile } from "./file-access.ts";
import { read } from "./observable.ts";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { clickWord, tabsOf, withWords } from "./testing/clicked-word.ts";
import { FakePickedFile } from "./testing/fake-picked-file.ts";
import { dicFile, dictionaryWithHeadword } from "./testing/hunspell-picks.ts";
import { pickAgain } from "./testing/managed-dictionaries.ts";
import { IMPORTED } from "./testing/picked-dictionaries.ts";
import { binary } from "./testing/stardict-files.ts";
import { namedFile } from "./testing/video-file.ts";

/** The files of a dictionary `bookname` whose only Headword is "pan". */
const panDictionary = (bookname: string): PickedFile[] =>
  dictionaryWithHeadword("pan", bookname);

/**
 * An .aff whose flag S gives a word the form with `suffix` at its end: with the
 * default, "pan/S" in a .dic makes "panic" a form of "pan".
 */
const affFile = (name: string, suffix = "ic") =>
  new FakePickedFile(name, binary(`SFX S Y 1\nSFX S 0 ${suffix} .\n`));

/** The warning that files of these names were left out of a pick. */
const ignored = (...names: string[]) => ({
  code: "open.files-ignored",
  params: { names },
});

/**
 * The names of the dictionaries whose Tab shows "pan" for a click on the Word
 * "panic".
 */
async function foundIn(harness: AppHarness): Promise<string[]> {
  clickWord(harness, "panic");
  await settled();
  return tabsOf(harness).flatMap(({ name, lookup }) => {
    const shown = read(lookup);
    const hasPan =
      shown.kind === "found" &&
      shown.articles.some(({ headword }) => headword === "pan");
    return hasPan ? [name] : [];
  });
}

describe("a pick with a Hunspell pair", () => {
  it("imports the dictionary with its inflected forms (DICT-30)", async () => {
    const harness = await withWords();

    await harness.importDictionaries(
      ...panDictionary("Czech"),
      affFile("en.aff"),
      dicFile("en.dic", ["pan/S"]),
    );
    await settled();

    expect(await foundIn(harness)).toEqual(["Czech"]);
    expect(harness.notices).toEqual([]);
  });

  it("makes the forms of every dictionary of the pick (DICT-30)", async () => {
    const harness = await withWords();

    await harness.importDictionaries(
      ...panDictionary("Czech"),
      affFile("en.aff"),
      ...panDictionary("English"),
      dicFile("en.dic", ["pan/S"]),
    );
    await settled();

    expect(await foundIn(harness)).toEqual(["Czech", "English"]);
  });

  it("pairs files whose base names and extensions differ in case (OPEN-15)", async () => {
    const harness = await withWords();

    await harness.importDictionaries(
      ...panDictionary("Czech"),
      affFile("En.AFF"),
      dicFile("eN.Dic", ["pan/S"]),
    );
    await settled();

    expect(await foundIn(harness)).toEqual(["Czech"]);
    expect(harness.notices).toEqual([]);
  });

  it("applies its only pair and ignores a stray file beside it (DICT-30)", async () => {
    const harness = await withWords();

    await harness.importDictionaries(
      ...panDictionary("Czech"),
      dicFile("de.dic", []),
      affFile("en.aff"),
      dicFile("en.dic", ["pan/S"]),
    );
    await settled();

    expect(await foundIn(harness)).toEqual(["Czech"]);
    expect(harness.notices).toEqual([ignored("de.dic")]);
  });

  it("names all ignored files in the order of the pick (DICT-26)", async () => {
    const harness = await withWords();

    await harness.importDictionaries(
      dicFile("fr.dic", []),
      namedFile("film.mp4"),
      affFile("en.aff"),
      ...panDictionary("Czech"),
      namedFile("notes.txt"),
      dicFile("en.dic", ["pan/S"]),
      affFile("de.aff"),
    );

    expect(harness.notices).toEqual([
      ignored("fr.dic", "film.mp4", "notes.txt", "de.aff"),
    ]);
  });

  // Only the pair that is to win makes "panic" a form of "pan".
  it.each([
    {
      title: "the .aff equal in case to the .dic goes before an earlier one",
      pick: [
        affFile("EN.aff", "ed"),
        affFile("en.aff"),
        dicFile("en.dic", ["pan/S"]),
      ],
      left: "EN.aff",
    },
    {
      title: "of .aff files that differ in case the first by code points goes",
      pick: [
        affFile("eN.aff", "ed"),
        affFile("En.aff"),
        dicFile("en.dic", ["pan/S"]),
      ],
      left: "eN.aff",
    },
    {
      title: "the .dic equal in case wins",
      pick: [
        affFile("en.aff"),
        dicFile("EN.dic", []),
        dicFile("en.dic", ["pan/S"]),
      ],
      left: "EN.dic",
    },
    {
      title: "of .dic files that differ in case the first by code points wins",
      pick: [
        affFile("en.aff"),
        dicFile("eN.dic", []),
        dicFile("En.dic", ["pan/S"]),
      ],
      left: "eN.dic",
    },
  ])("pairs by OPEN-15: $title", async ({ pick, left }) => {
    const harness = await withWords();

    await harness.importDictionaries(...panDictionary("Czech"), ...pick);
    await settled();

    expect(await foundIn(harness)).toEqual(["Czech"]);
    expect(harness.notices).toEqual([ignored(left)]);
  });
});

describe("dict.pick-again with a Hunspell pair", () => {
  it("imports the dictionary with its inflected forms (DICT-30)", async () => {
    const harness = await withWords();
    // Without its .ifo the import fails.
    await harness.importDictionaries(...panDictionary("Czech").slice(1));
    const [failed] = harness.dictionaries;
    expect(failed).toMatchObject({ state: "failed" });

    await pickAgain(harness, failed!.id, [
      ...panDictionary("Czech"),
      affFile("en.aff"),
      dicFile("en.dic", ["pan/S"]),
    ]);
    await settled();

    expect(await foundIn(harness)).toEqual(["Czech"]);
    expect(harness.notices).toEqual([]);
  });
});

describe("a pick without exactly one Hunspell pair", () => {
  it.each([
    {
      title: "several pairs",
      pick: [
        affFile("en.aff"),
        dicFile("en.dic", ["pan/S"]),
        affFile("de.aff"),
        dicFile("de.dic", ["pan/S"]),
      ],
    },
    {
      title: "a second pair of files that differ in case",
      pick: [
        affFile("en.aff"),
        affFile("En.aff"),
        dicFile("en.dic", ["pan/S"]),
        dicFile("EN.dic", ["pan/S"]),
      ],
    },
    { title: "an .aff without a .dic", pick: [affFile("en.aff")] },
    { title: "a .dic without an .aff", pick: [dicFile("en.dic", ["pan/S"])] },
    {
      title: "an .aff and a .dic of other base names",
      pick: [affFile("en.aff"), dicFile("de.dic", ["pan/S"])],
    },
  ])(
    "imports without forms and ignores them all: $title (DICT-30)",
    async ({ pick }) => {
      const harness = await withWords();

      await harness.importDictionaries(...panDictionary("Czech"), ...pick);
      await settled();

      expect(harness.dictionaries).toMatchObject([
        { name: "Czech", ...IMPORTED },
      ]);
      expect(await foundIn(harness)).toEqual([]);
      expect(harness.notices).toEqual([
        ignored(...pick.map(({ name }) => name)),
      ]);
    },
  );

  it("applies the pair when one of its dictionaries is incomplete (DICT-30)", async () => {
    const harness = await withWords();

    await harness.importDictionaries(
      ...panDictionary("Czech"),
      ...panDictionary("English").slice(1),
      affFile("en.aff"),
      dicFile("en.dic", ["pan/S"]),
    );
    await settled();

    expect(await foundIn(harness)).toEqual(["Czech"]);
    expect(harness.notices).toMatchObject([
      { code: "dict.import-failed", params: { reason: "incomplete" } },
    ]);
  });

  it("imports nothing of a pair without a dictionary, and says so", async () => {
    const harness = await withWords();

    await harness.importDictionaries(
      affFile("en.aff"),
      dicFile("en.dic", ["pan/S"]),
    );

    expect(harness.dictionaries).toEqual([]);
    expect(harness.notices).toEqual([ignored("en.aff", "en.dic")]);
  });

  it("leaves out the pair of a pick whose only dictionary is incomplete (DICT-30)", async () => {
    const harness = await withWords();

    // Without its .ifo the import fails.
    await harness.importDictionaries(
      ...panDictionary("Czech").slice(1),
      affFile("en.aff"),
      dicFile("en.dic", ["pan/S"]),
    );
    await settled();

    expect(harness.dictionaries).toMatchObject([{ state: "failed" }]);
    expect(harness.notices).toMatchObject([
      { code: "dict.import-failed", params: { reason: "incomplete" } },
      ignored("en.aff", "en.dic"),
    ]);
  });
});
