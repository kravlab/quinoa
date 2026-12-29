// What happens to a listing of a DictionaryStore that crashes or loses the tab that
// did the work for it (DICT-2, DICT-20, STORE-23).
import { describe, expect, it } from "vitest";
import { settled } from "../testing/app-harness.ts";
import { inSecondTab } from "../testing/second-tab.ts";
import { small } from "./dictionary-store-harness.contract.ts";

describe("a listing", () => {
  it.each([
    { how: "crash", told: [{ reason: "crashed" }] },
    { how: "loss", told: [] },
  ] as const)(
    "that a $how ends is repeated once the store is open again, and only the cause of a crash is told (ERR-14)",
    async ({ how, told }) => {
      const tab = await inSecondTab();
      const letGo = tab.fake.holdLists();
      const listed = tab.store.list();
      await settled();

      await tab.replaceOwner(how);
      letGo();

      expect(await listed).toEqual({
        dictionaries: [small("kept")],
        damaged: [],
      });
      expect(tab.fake.opens).toBe(2);
      expect(tab.told).toMatchObject(told);
    },
    1000,
  );
});
