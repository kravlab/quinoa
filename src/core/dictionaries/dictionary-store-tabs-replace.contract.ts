// The part of the DictionaryStore contract of several tabs about imports of one
// dictionary by more than one of them (DICT-31).
import { describe, expect, it } from "vitest";
import {
  importStarDict,
  pickedFiles,
  type DictionaryStoreHarness,
} from "./dictionary-store-harness.contract.ts";
import type { DictionaryStore } from "./dictionary-store.ts";

/**
 * Defines these tests; `startTwo` gives the open stores of two tabs per test, the
 * first of which has imported "kept".
 */
export function describeReplacingInTabs(
  startTwo: () => Promise<{
    readonly harness: DictionaryStoreHarness;
    readonly first: DictionaryStore;
    readonly second: DictionaryStore;
  }>,
): void {
  describe("a dictionary that another tab imports too", () => {
    it("is told of the other imports, whichever tab has the pool", async () => {
      const { harness, first, second } = await startTwo();
      const files = await pickedFiles(harness);
      const other = await pickedFiles(harness, { ifo: { bookname: "Other" } });

      const a = await importStarDict(second, "a", files);
      const different = await importStarDict(second, "other", other);
      const b = await importStarDict(first, "b", files);

      expect(a.otherImports).toEqual(["kept"]);
      expect(different.otherImports).toEqual([]);
      expect(b.otherImports.toSorted()).toEqual(["a", "kept"]);
    });
  });
}
