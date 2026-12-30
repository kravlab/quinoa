// The part of the DictionaryStore contract about the inflected forms that a
// Hunspell pair makes (DICT-21, DICT-22, DICT-24, DICT-29).
import { describe, expect, it } from "vitest";
import { numbering } from "../testing/import-with-forms.ts";
import {
  binary,
  idxRecord,
  synRecord,
  type StarDictContents,
} from "../testing/stardict-files.ts";
import {
  expectOnlyKept,
  findIn,
  pickedFiles,
  small,
  withKept,
  type OpenedStore,
  type StartStore,
} from "./dictionary-store-harness.contract.ts";
import type { HunspellPair, ImportOptions } from "./dictionary-store.ts";

/** Gives a word the form with "s" at its end by the flag S. */
const PLURAL = "SFX S Y 1\nSFX S 0 s .\n";

/** Defines these tests; `open` gives a store per test. */
export function describeForms(open: StartStore): void {
  describe("generated forms", () => {
    /** A pair of files with these contents, each a binary literal. */
    const pairOf = (
      { harness }: OpenedStore,
      { aff = PLURAL, dic = "1\nab/S\n" } = {},
    ): HunspellPair => ({
      aff: harness.pickedFile("en.aff", binary(aff)),
      dic: harness.pickedFile("en.dic", binary(dic)),
    });

    /** Imports a dictionary "a" with this pair. */
    async function importWith(
      { harness, store }: OpenedStore,
      hunspell: HunspellPair,
      contents?: StarDictContents,
      options: Partial<ImportOptions> = {},
    ) {
      const files = await pickedFiles(harness, contents);
      return store.import(
        { id: "a", format: "stardict", files, hunspell },
        { signal: new AbortController().signal, onProgress() {}, ...options },
      );
    }

    it("lead to the articles of their Headword", async () => {
      const opened = await open();

      await importWith(opened, pairOf(opened));

      const found = await findIn(opened.store, "a", "primary", "abs");
      expect(found).toMatchObject([{ headword: "ab", kind: "form" }]);
    });

    it("are of Headwords only, and a synonym keeps its kind", async () => {
      const opened = await open();
      const { store } = opened;

      // "abs" is another word for the article of "ab", and in the .dic as well.
      await importWith(opened, pairOf(opened, { dic: "2\nab/S\nabs/S\n" }), {
        ifo: { synwordcount: "1" },
        syn: synRecord("abs", 0),
      });

      expect(await findIn(store, "a", "primary", "abs")).toMatchObject([
        { headword: "ab", kind: "synonym" },
      ]);
      expect(await findIn(store, "a", "primary", "abss")).toEqual([]);
    });

    it("come from files in ISO 8859-1, and have a secondary key", async () => {
      const opened = await open();

      await importWith(opened, pairOf(opened, { dic: "1\ncaf\xe9/S\n" }), {
        // As UTF-8, which StarDict files always are.
        idx: idxRecord("caf\xc3\xa9", 0, 3),
      });

      const form = [{ headword: "café", kind: "form" }];
      const { store } = opened;
      expect(await findIn(store, "a", "primary", "cafés")).toMatchObject(form);
      expect(await findIn(store, "a", "secondary", "cafes")).toMatchObject(
        form,
      );
    });

    it("are missing, with the reason for good, when the pair is damaged", async () => {
      const opened = await open();
      const { harness, store } = opened;

      // The .dic says that it has far more words, which only its end refutes.
      const { formsFailure, ...imported } = await importWith(
        opened,
        pairOf(opened, { dic: "9000\nab/S\n" }),
      );

      expect(formsFailure).toBeInstanceOf(Error);
      expect(formsFailure).toMatchObject({
        name: "FormsFailure",
        cause: { message: expect.stringContaining("9000") },
      });
      const stored = { ...small("a"), withoutForms: "damaged" };
      expect(imported).toEqual({ ...stored, otherImports: [] });
      expect(await findIn(store, "a", "primary", "abs")).toEqual([]);
      expect(await findIn(store, "a", "primary", "ab")).toHaveLength(1);
      expect(await (await harness.visit()).open()).toEqual({
        dictionaries: [stored],
        damaged: [],
      });
    });

    it.each(["aff", "dic"] as const)(
      "are missing when the .%s cannot be read",
      async (part) => {
        const opened = await open();
        const { harness, store } = opened;
        const gone = await harness.unreadableFile(`en.${part}`);

        const imported = await importWith(opened, {
          ...pairOf(opened),
          [part]: gone,
        });

        expect(imported).toMatchObject({ withoutForms: "unreadable" });
        expect(imported.formsFailure?.cause).toBeInstanceOf(Error);
        expect(await findIn(store, "a", "primary", "ab")).toHaveLength(1);
      },
    );

    it("are all missing when they are too many", async () => {
      const opened = await open();
      const { store } = opened;
      const words = Array.from({ length: 1000 }, (_, index) => `w${index}x`);

      const imported = await importWith(
        opened,
        pairOf(opened, {
          aff: numbering("S", 101),
          dic: ["1000", ...words.map((word) => `${word}/S`)].join("\n"),
        }),
        {
          ifo: { wordcount: "1000" },
          idx: words.map((word) => idxRecord(word, 0, 3)).join(""),
        },
      );

      expect(imported).toMatchObject({ withoutForms: "too-many-forms" });
      expect(await findIn(store, "a", "primary", "w0x1")).toEqual([]);
      expect(await findIn(store, "a", "primary", "w0x")).toHaveLength(1);
    });

    it("leave nothing when the import is cancelled while they are made", async () => {
      const opened = await withKept(open);
      const controller = new AbortController();
      const reason = { because: "cancelled" };
      // Nearly all of the import, and more than one read.
      const dic = `40000\n${"ab/S\n".repeat(40_000)}`;

      const ended = importWith(opened, pairOf(opened, { dic }), undefined, {
        signal: controller.signal,
        onProgress(share) {
          if (share > 0.5) controller.abort(reason);
        },
      });

      await expect(ended).rejects.toBe(reason);
      await expectOnlyKept(opened);
    });
  });
}
