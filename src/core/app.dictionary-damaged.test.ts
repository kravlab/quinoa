// A dictionary whose file cannot be opened at the start, through the app (DICT-20).
import { describe, expect, it } from "vitest";
import { clickWord } from "./testing/clicked-word.ts";
import { storedEntries, storeEntries } from "./testing/dictionary-entries.ts";
import {
  nextVisit,
  rowNames,
  runSettled,
  tabNames,
  withDictionaries,
} from "./testing/managed-dictionaries.ts";

describe("a dictionary found damaged at the start", () => {
  it("has a place among the imported ones, and can be moved (DICT-25)", async () => {
    const { harness: first, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids as [string, string];
    first.dictionaryStore.damage(one);
    const second = await nextVisit(first);
    expect(rowNames(second)).toEqual([null, "Two"]);

    await runSettled(second, {
      id: "dict.move",
      args: { dictionary: two, place: 0 },
    });
    expect(rowNames(second)).toEqual(["Two", null]);
    await runSettled(second, {
      id: "dict.move",
      args: { dictionary: one, place: 0 },
    });

    expect(rowNames(second)).toEqual([null, "Two"]);
  });

  it("has no Tab, and keeps in its entry whether it is enabled (DICT-31)", async () => {
    const { harness: first, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids as [string, string];
    const entries = [
      { id: one, enabled: false },
      { id: two, enabled: true },
    ];
    await storeEntries(first, entries);
    first.dictionaryStore.damage(one);
    const second = await nextVisit(first);

    await runSettled(second, {
      id: "dict.set-enabled",
      args: { dictionary: one, enabled: true },
    });

    clickWord(second, "panic");
    expect(tabNames(second)).toEqual(["Two"]);
    expect(second.dictionaries).toMatchObject([
      { state: "damaged" },
      { state: "imported" },
    ]);
    expect(await storedEntries(second)).toEqual(entries);
  });

  it("comes last without an entry, and gets one (STORE-2)", async () => {
    const { harness: first, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids as [string, string];
    await storeEntries(first, [{ id: two, enabled: true }]);
    first.dictionaryStore.damage(one);

    const second = await nextVisit(first);

    expect(rowNames(second)).toEqual(["Two", null]);
    expect(await storedEntries(second)).toEqual([
      { id: two, enabled: true },
      { id: one, enabled: true },
    ]);
  });
});
