// The part of the DictionaryStore contract about the plain read by a key, on which
// the lookup steps of DICT-14 rest.
import { describe, expect, it } from "vitest";
import {
  binary,
  idxRecord,
  synRecord,
  type StarDictContents,
} from "../testing/stardict-files.ts";
import {
  findIn,
  importStarDict,
  pickedFiles,
  type StartStore,
} from "./dictionary-store-harness.contract.ts";
import type { DictionaryStore } from "./dictionary-store.ts";

/** An entry of a dictionary, in binary literals. */
interface Entry {
  readonly headword: string;
  readonly body: string;
  readonly synonyms?: readonly string[];
}

/**
 * The contents of a dictionary with these entries, whose articles stand in the
 * .dict in the same order.
 */
function contentsOf(entries: readonly Entry[]): StarDictContents {
  let idx = "";
  let dict = "";
  let syn = "";
  entries.forEach(({ headword, body, synonyms = [] }, index) => {
    idx += idxRecord(headword, dict.length, body.length);
    dict += body;
    for (const word of synonyms) syn += synRecord(word, index);
  });
  return { ifo: { wordcount: `${entries.length}` }, idx, dict, syn };
}

/** Defines these tests; `open` gives a store per test. */
export function describeFinding(open: StartStore): void {
  describe("find", () => {
    /** A store that has a dictionary "a" with these entries. */
    async function storeWith(...entries: Entry[]) {
      const { harness, store } = await open();
      await importStarDict(
        store,
        "a",
        await pickedFiles(harness, contentsOf(entries)),
      );
      return store;
    }

    it("gives the article of a primary key as the dictionary has it", async () => {
      const store = await storeWith(
        { headword: "Mr.", body: "\0\xff\x80\r\n" },
        { headword: "run", body: "go fast" },
      );

      expect(await findIn(store, "a", "primary", "mr")).toEqual([
        {
          headword: "Mr.",
          kind: "headword",
          contentType: "m",
          body: binary("\0\xff\x80\r\n"),
        },
      ]);
    });

    it("gives an article without a body with an empty one", async () => {
      const store = await storeWith(
        { headword: "run", body: "" },
        { headword: "walk", body: "go" },
      );

      expect(await findIn(store, "a", "primary", "run")).toEqual([
        {
          headword: "run",
          kind: "headword",
          contentType: "m",
          body: new Uint8Array(0),
        },
      ]);
    });

    it("gives the article of a synonym under its Headword", async () => {
      const store = await storeWith(
        { headword: "run", body: "go fast" },
        { headword: "go", body: "move", synonyms: ["Went", "gone"] },
      );

      const found = await findIn(store, "a", "primary", "went");

      expect(found).toEqual([
        {
          headword: "go",
          kind: "synonym",
          contentType: "m",
          body: binary("move"),
        },
      ]);
      expect(await findIn(store, "a", "primary", "gone")).toEqual(found);
    });

    /** The Headword and the kind of each article that `find` gives. */
    async function found(
      store: DictionaryStore,
      by: "primary" | "secondary",
      key: string,
    ): Promise<string[]> {
      const articles = await findIn(store, "a", by, key);
      return articles.map(({ headword, kind }) => `${headword}: ${kind}`);
    }

    it("gives every article that has the key, in the order of the import", async () => {
      const store = await storeWith(
        { headword: "run", body: "go fast" },
        { headword: "walk", body: "go" },
        { headword: "Run", body: "a brook" },
        { headword: "jog", body: "go for sport", synonyms: ["run"] },
      );

      expect(await found(store, "primary", "run")).toEqual([
        "run: headword",
        "Run: headword",
        "jog: synonym",
      ]);
    });

    it("tells the primary keys from the secondary ones", async () => {
      const store = await storeWith(
        { headword: "r\xc3\xa9sum\xc3\xa9", body: "a summary" },
        { headword: "resume", body: "go on" },
      );

      expect(await found(store, "primary", "resume")).toEqual([
        "resume: headword",
      ]);
      expect(await found(store, "secondary", "resume")).toEqual([
        "résumé: headword",
        "resume: headword",
      ]);
      expect(await found(store, "secondary", "résumé")).toEqual([]);
    });

    it("gives an article once, as its Headword, when a synonym has the same key", async () => {
      const store = await storeWith({
        headword: "Run.",
        body: "go fast",
        synonyms: ["run", "RUN"],
      });

      expect(await found(store, "primary", "run")).toEqual(["Run.: headword"]);
    });

    it("gives an article once whose terms share only the secondary key", async () => {
      const store = await storeWith({
        headword: "r\xc3\xa9sum\xc3\xa9",
        body: "a summary",
        synonyms: ["resume", "resum\xc3\xa9"],
      });

      expect(await found(store, "secondary", "resume")).toEqual([
        "résumé: headword",
      ]);
      expect(await found(store, "primary", "resume")).toEqual([
        "résumé: synonym",
      ]);
    });

    it("gives nothing for a key that no term has", async () => {
      const store = await storeWith({ headword: "run", body: "go fast" });

      expect(await findIn(store, "a", "primary", "ru")).toEqual([]);
      expect(await findIn(store, "a", "secondary", "Run")).toEqual([]);
    });

    it("searches only the dictionary it is asked for", async () => {
      const { harness, store } = await open();
      const first = contentsOf([{ headword: "run", body: "go fast" }]);
      const second = contentsOf([{ headword: "Run", body: "a brook" }]);
      await importStarDict(store, "a", await pickedFiles(harness, first));
      await importStarDict(store, "b", await pickedFiles(harness, second));

      expect(await found(store, "primary", "run")).toEqual(["run: headword"]);
    });

    it("finds in an earlier visit's dictionary, and rejects for an unknown one", async () => {
      const { harness, store } = await open();
      await importStarDict(store, "a", await pickedFiles(harness));

      const later = await harness.visit();
      await later.open();

      expect(await found(later, "primary", "ab")).toEqual(["ab: headword"]);
      await expect(findIn(later, "b", "primary", "ab")).rejects.toThrow(
        'There is no dictionary "b".',
      );
    });

    it("rejects with the reason of a signal that has fired (ARCH-23)", async () => {
      const store = await storeWith({ headword: "run", body: "go fast" });
      const controller = new AbortController();
      const reason = { because: "cancelled" };
      controller.abort(reason);

      const ended = findIn(store, "a", "primary", "run", controller.signal);

      await expect(ended).rejects.toBe(reason);
    });

    it("rejects with the reason when the signal fires meanwhile", async () => {
      const store = await storeWith({ headword: "run", body: "go fast" });
      const controller = new AbortController();
      const reason = { because: "cancelled" };

      const ended = findIn(store, "a", "primary", "run", controller.signal);
      controller.abort(reason);

      await expect(ended).rejects.toBe(reason);
      expect(await found(store, "primary", "run")).toEqual(["run: headword"]);
    });
  });
}
