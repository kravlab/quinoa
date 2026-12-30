// The part of the DictionaryStore contract of several tabs about dictionaries that
// one tab removes while another one still lists them (POP-13), or fails to remove
// (DICT-32).
import { describe, expect, it } from "vitest";
import {
  expectMissing,
  findIn,
  importStarDict,
  pickedFiles,
  small,
  type TabsHarness,
} from "./dictionary-store-harness.contract.ts";
import type { DictionaryStore } from "./dictionary-store.ts";

/**
 * Defines these tests; `startTwo` gives the open stores of two tabs per test, and
 * `startHarness` a storage that has none yet.
 */
export function describeRemovingInTabs(
  startTwo: () => Promise<{
    readonly harness: TabsHarness;
    readonly first: DictionaryStore;
    readonly second: DictionaryStore;
  }>,
  startHarness: () => Promise<TabsHarness>,
): void {
  describe("a dictionary whose removal has failed", () => {
    it("is still listed and found in every tab (DICT-32)", async () => {
      const harness = await startHarness();
      const { store: first, failRemovals } =
        await harness.visitAndFailRemovals();
      await importStarDict(first, "kept", await pickedFiles(harness));
      const second = await harness.beside();
      await second.open();
      await failRemovals();

      await expect(first.remove("kept")).rejects.toBeDefined();

      for (const store of [first, second]) {
        expect(await store.list()).toEqual({
          dictionaries: [small("kept")],
          damaged: [],
        });
        expect(await findIn(store, "kept", "primary", "ab")).toHaveLength(1);
      }
    });
  });

  describe("a dictionary that another tab has removed", () => {
    it("is missing for a search, whichever tab has the pool (POP-13)", async () => {
      const { harness, first, second } = await startTwo();
      const files = await pickedFiles(harness);
      await importStarDict(first, "a", files);
      await importStarDict(first, "b", files);

      await first.remove("a");
      await second.remove("b");

      await expectMissing(second, "a");
      await expectMissing(first, "b");
    });
  });
}
