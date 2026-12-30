// The part of the DictionaryStore contract about what an import leaves, and what
// it does not (DICT-4, DICT-7, DICT-8).
import { describe, expect, it } from "vitest";
import {
  findIn,
  importStarDict,
  pickedFiles,
  small,
  withKept,
  type StartHarness,
  type StartStore,
} from "./dictionary-store-harness.contract.ts";

/** Defines these tests; `start` gives a harness per test, `open` a store. */
export function describeImports(start: StartHarness, open: StartStore): void {
  describe("imports", () => {
    it("has no dictionaries at first", async () => {
      const store = await (await start()).visit();

      expect(await store.open()).toEqual({ dictionaries: [], damaged: [] });
    });

    it("keeps an imported dictionary for later visits", async () => {
      const { harness, store } = await open();
      const files = await pickedFiles(harness);

      const imported = await importStarDict(store, "a", files);

      expect(imported).toEqual({ ...small("a"), otherImports: [] });
      expect(await (await harness.visit()).open()).toEqual({
        dictionaries: [small("a")],
        damaged: [],
      });
    });

    it("keeps every dictionary under its id, also of the same files", async () => {
      const { harness, store } = await open();
      const files = await pickedFiles(harness);
      const other = await pickedFiles(harness, { ifo: { bookname: "Other" } });

      await importStarDict(store, "a", files);
      await importStarDict(store, "b", other);
      await importStarDict(store, "c", files);

      const { dictionaries } = await (await harness.visit()).open();
      expect(
        dictionaries.map(({ id, name }) => `${id}: ${name}`).sort(),
      ).toEqual(["a: Small", "b: Other", "c: Small"]);
    });

    it("tells which others are imports of the same dictionary (DICT-31)", async () => {
      const { harness, store } = await open();
      const files = await pickedFiles(harness);
      const other = await pickedFiles(harness, { ifo: { bookname: "Other" } });

      const told = [
        await importStarDict(store, "a", files),
        await importStarDict(store, "b", other),
        await importStarDict(store, "c", files),
      ].map(({ otherImports }) => otherImports);

      expect(told).toEqual([[], [], ["a"]]);
    });

    it("does not open an unavailable storage, and takes nothing from it", async () => {
      const { harness } = await withKept(open);
      const refused = await harness.visit();
      const makeAvailable = await harness.makeUnavailable();

      await expect(refused.open()).rejects.toThrow();

      await makeAvailable();
      const later = await harness.visit();
      expect(await later.open()).toMatchObject({
        dictionaries: [{ id: "kept" }],
      });
      expect(await findIn(later, "kept", "primary", "ab")).toHaveLength(1);
    });

    it("can be searched while an import runs", async () => {
      const { harness, store } = await withKept(open);
      let found: Promise<unknown> | null = null;

      await importStarDict(store, "a", await pickedFiles(harness), {
        onProgress: () => (found ??= findIn(store, "kept", "primary", "ab")),
      });

      expect(await found).toHaveLength(1);
    });

    it("rejects a job of an unknown format", async () => {
      const { harness, store } = await open();
      const files = await pickedFiles(harness);
      const { signal } = new AbortController();

      await expect(
        store.import(
          { id: "a", format: "other", files },
          { signal, onProgress() {} },
        ),
      ).rejects.toThrow('There is no dictionary format "other".');
      expect(await (await harness.visit()).open()).toMatchObject({
        dictionaries: [],
      });
    });

    it("tells how far it is, up to 1", async () => {
      const { harness, store } = await open();
      // Three chunks of a StarDict file.
      const files = await pickedFiles(harness, {
        dict: "-".repeat(2 * 1024 * 1024 + 1),
      });
      const told: number[] = [];

      await importStarDict(store, "a", files, {
        onProgress: (share) => told.push(share),
      });

      expect(told.at(-1)).toBe(1);
      expect(told).toEqual(told.toSorted((a, b) => a - b));
      expect(told[0]).toBeGreaterThanOrEqual(0);
    });
  });
}
