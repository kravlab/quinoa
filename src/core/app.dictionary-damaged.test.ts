// A dictionary whose file cannot be opened at the start, or that a lookup has found
// damaged, through the app (DICT-20).
import { describe, expect, it } from "vitest";
import { settled } from "./testing/app-harness.ts";
import { clickWord, lookUp } from "./testing/clicked-word.ts";
import { storedEntries, storeEntries } from "./testing/dictionary-entries.ts";
import {
  nextVisit,
  rowNames,
  runSettled,
  tabNames,
  withDictionaries,
} from "./testing/managed-dictionaries.ts";
import { holdRemovals, inTwoTabs, openTab } from "./testing/open-tabs.ts";
import { dictionaryNamed, IMPORTED } from "./testing/picked-dictionaries.ts";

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

  it("comes last without an entry, and gets one (STORE-21)", async () => {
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

describe("a dictionary that a lookup has found damaged", () => {
  /**
   * Two tabs with "One" and "Two", where a lookup of the first one has found "One"
   * damaged. As long as they are open, a later one can open its file.
   */
  async function withFoundDamaged() {
    const { pool, first, ids } = await inTwoTabs("One", "Two");
    const [one, two] = ids as [string, string];
    first.dictionaryStore.damage(one);
    await lookUp(first);
    const report = {
      code: "dict.damaged",
      params: { dictionary: one, name: "One" },
    };
    return { pool, first, one, two, report };
  }

  it("is still marked on its row at a later visit (DICT-20, STORE-21)", async () => {
    const { pool, first, one, two, report } = await withFoundDamaged();

    const later = await openTab(first, pool);

    expect(await storedEntries(first)).toEqual([
      { id: one, enabled: true, damaged: true },
      { id: two, enabled: true },
    ]);
    expect(later.dictionaries).toEqual([
      { id: one, name: "One", ...IMPORTED, damaged: report },
      { id: two, name: "Two", ...IMPORTED },
    ]);
  });

  it("is reported by a later visit when a lookup of that finds it so, once (DICT-20)", async () => {
    const { pool, first, report } = await withFoundDamaged();
    const later = await openTab(first, pool);
    expect(later.logger.entries).toEqual([]);

    await lookUp(later);
    await lookUp(later);

    expect(
      later.logger.entries.filter(({ code }) => code === "dict.damaged"),
    ).toMatchObject([
      { ...report, level: "error", cause: { reason: "damaged" } },
    ]);
  });

  it("keeps the mark until a replacement has succeeded (DICT-31)", async () => {
    const { pool, first, one, report } = await withFoundDamaged();
    first.dictionaryStore.failImports(new Error("bug"));
    await first.importDictionaries(...dictionaryNamed("again", "One"));
    const afterFailure = await openTab(first, pool);
    expect(afterFailure.dictionaries).toMatchObject([
      { id: one, damaged: report },
      IMPORTED,
    ]);
    first.dictionaryStore.restore();

    await first.importDictionaries(...dictionaryNamed("again", "One"));

    const afterSuccess = await openTab(first, pool);
    expect(afterSuccess.dictionaries).toMatchObject([
      { name: "One", ...IMPORTED },
      { name: "Two", ...IMPORTED },
    ]);
  });

  it("keeps the mark of a new import found so before the older file is deleted (DICT-31)", async () => {
    const { pool, first } = await inTwoTabs("One");
    const letGo = holdRemovals(first);
    await first.importDictionaries(...dictionaryNamed("again", "One"));
    const { id } = first.dictionaries[0]!;
    first.dictionaryStore.damage(id);
    await lookUp(first);

    letGo();
    await settled();

    const later = await openTab(first, pool);
    expect(later.dictionaries).toMatchObject([
      { id, damaged: { code: "dict.damaged" } },
    ]);
  });
});
