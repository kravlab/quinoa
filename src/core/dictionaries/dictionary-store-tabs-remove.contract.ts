// The part of the DictionaryStore contract of several tabs about dictionaries that
// one tab removes while another one still lists them (POP-13).
import { describe, it } from "vitest";
import {
  expectMissing,
  importStarDict,
  pickedFiles,
  type DictionaryStoreHarness,
} from "./dictionary-store-harness.contract.ts";
import type { DictionaryStore } from "./dictionary-store.ts";

/** Defines these tests; `startTwo` gives the open stores of two tabs per test. */
export function describeRemovingInTabs(
  startTwo: () => Promise<{
    readonly harness: DictionaryStoreHarness;
    readonly first: DictionaryStore;
    readonly second: DictionaryStore;
  }>,
): void {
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
