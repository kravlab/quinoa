// The part of the DictionaryStore contract about removing dictionaries (DICT-25).
import { describe, expect, it } from "vitest";
import {
  expectMissing,
  findIn,
  importStarDict,
  pickedFiles,
  small,
  withKept,
  type StartStore,
} from "./dictionary-store-harness.contract.ts";

/** Defines these tests; `open` gives a store per test. */
export function describeRemoving(open: StartStore): void {
  describe("remove", () => {
    it("takes the dictionary away for good, and no other one", async () => {
      const { harness, store } = await withKept(open);
      await importStarDict(store, "a", await pickedFiles(harness));

      await store.remove("a");

      await expectMissing(store, "a");
      expect(await findIn(store, "kept", "primary", "ab")).toHaveLength(1);
      expect(await (await harness.visit()).open()).toEqual({
        dictionaries: [small("kept")],
        damaged: [],
      });
    });

    it("takes away a damaged dictionary as well (DICT-20)", async () => {
      const { harness, store } = await withKept(open);
      await importStarDict(store, "hurt", await pickedFiles(harness));
      await harness.damage("hurt");
      const later = await harness.visit();
      await later.open();

      await later.remove("hurt");

      expect(await (await harness.visit()).open()).toEqual({
        dictionaries: [small("kept")],
        damaged: [],
      });
    });

    it("leaves a dictionary whose file cannot be deleted (DICT-32)", async () => {
      const { harness } = await withKept(open);
      const { store, failRemovals } = await harness.visitAndFailRemovals();
      await failRemovals();

      await expect(store.remove("kept")).rejects.toBeDefined();

      expect(await store.list()).toEqual({
        dictionaries: [small("kept")],
        damaged: [],
      });
      expect(await findIn(store, "kept", "primary", "ab")).toHaveLength(1);
    });

    it("leaves such a damaged dictionary as well (DICT-20)", async () => {
      const { harness } = await withKept(open);
      await harness.damage("kept");
      const { store, failRemovals } = await harness.visitAndFailRemovals();
      const before = await store.list();
      expect(before.damaged).toMatchObject([{ id: "kept" }]);
      await failRemovals();

      await expect(store.remove("kept")).rejects.toBeDefined();

      expect(await store.list()).toEqual(before);
    });

    it("does nothing for an id that no dictionary has", async () => {
      const { store } = await withKept(open);
      await store.remove("kept");

      await expect(store.remove("kept")).resolves.toBeUndefined();
      await expect(store.remove("never")).resolves.toBeUndefined();
    });

    it("can be called while an import runs, which goes on", async () => {
      const { harness, store } = await withKept(open);
      let removed: Promise<unknown> | null = null;

      await importStarDict(store, "a", await pickedFiles(harness), {
        onProgress: () =>
          (removed ??= Promise.all([store.remove("kept"), store.remove("a")])),
      });
      await removed;

      expect(await findIn(store, "a", "primary", "ab")).toHaveLength(1);
      expect(await (await harness.visit()).open()).toEqual({
        dictionaries: [small("a")],
        damaged: [],
      });
    });
  });
}
