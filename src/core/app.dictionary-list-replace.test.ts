// A dictionary that one tab replaces, in the other tabs, through the app (DICT-31,
// STORE-23).
import { describe, expect, it } from "vitest";
import {
  isStored,
  type DictionaryRow,
} from "./dictionaries/dictionary-list.ts";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { lookUp } from "./testing/clicked-word.ts";
import { storedEntries } from "./testing/dictionary-entries.ts";
import {
  pickAgain,
  rowNames,
  tabNames,
} from "./testing/managed-dictionaries.ts";
import {
  holdRemovals,
  inTwoTabs,
  listsOf,
  openTab,
} from "./testing/open-tabs.ts";
import { dictionaryNamed, IMPORTED } from "./testing/picked-dictionaries.ts";
import { move, remove, setEnabled } from "./testing/row-commands.ts";

/** Imports the dictionary "One" once more. */
const importAgain = (tab: AppHarness) =>
  tab.importDictionaries(...dictionaryNamed("again", "One"));

/** Imports a dictionary that no tab has. */
const importAnother = (tab: AppHarness) =>
  tab.importDictionaries(...dictionaryNamed("three", "Three"));

/** Two tabs that find "One", which is disabled before "Two", damaged at their start. */
async function withDamaged() {
  const {
    pool,
    first: earlier,
    second: other,
    ids,
  } = await inTwoTabs("One", "Two");
  const [damaged, two] = ids as [string, string];
  await setEnabled(earlier, damaged, false);
  earlier.dictionaryStore.damage(damaged);
  for (const tab of [other, earlier]) {
    tab.otherTabs.close();
    tab.dictionaryStore.close();
  }
  const first = await openTab(earlier, pool);
  const second = await openTab(earlier, pool);
  for (const { dictionaries } of [first, second]) {
    expect(dictionaries).toMatchObject([
      { id: damaged, state: "damaged" },
      { id: two },
    ]);
  }
  return { first, second, damaged, two };
}

describe("a replacement in one of two tabs", () => {
  it("has the place and the enablement of the older one in the other tab, which never lists both as imported", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    const [one, two] = ids as [string, string];
    await setEnabled(first, one, false);
    const lists = listsOf(second);

    await importAgain(first);

    const next = first.dictionaries[0]!.id;
    expect(next).not.toBe(one);
    expect(second.dictionaries).toMatchObject([
      { id: next, name: "One", state: "imported", enabled: false },
      { id: two, enabled: true },
    ]);
    const stored = lists.map((rows) => rows.filter(isStored));
    expect(stored.map((rows) => rows.map(({ name }) => name))).toEqual(
      lists.map(() => ["One", "Two"]),
    );
    expect(second.notices).toEqual([]);
    expect(second.logger.entries).toEqual([]);
  });

  it("is listed there while the older file is still being deleted", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    const letGo = holdRemovals(first);

    await importAgain(first);

    const next = first.dictionaries[0]!.id;
    const rows = [
      { id: next, name: "One", ...IMPORTED },
      { id: ids[1], name: "Two", ...IMPORTED },
    ];
    expect(first.dictionaryStore.ids).toHaveLength(3);
    expect(second.dictionaries).toEqual(rows);
    letGo();
    await settled();
    expect(first.dictionaryStore.ids).toEqual([ids[1], next]);
    expect(second.dictionaries).toEqual(rows);
    expect(await storedEntries(second)).toMatchObject([
      { id: next },
      { id: ids[1] },
    ]);
  });

  it("is listed there also when the older file cannot be deleted, which is reported by its own tab only (ERR-14)", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    first.dictionaryStore.failRemovals(new Error("disk"));

    await importAgain(first);

    const next = first.dictionaries[0]!.id;
    expect(next).not.toBe(ids[0]);
    expect(second.dictionaries).toMatchObject([{ id: next }, { id: ids[1] }]);
    await lookUp(second);
    expect(tabNames(second)).toEqual(["One", "Two"]);
    expect(first.notices).toMatchObject([{ code: "app.unexpected-error" }]);
    expect(second.notices).toEqual([]);
    expect(second.logger.entries).toEqual([]);
  });

  it("keeps the place that the older one has among the imports of the other tab", async () => {
    const { first, second } = await inTwoTabs("One", "Two");
    await second.importDictionaries(
      ...dictionaryNamed("failed", "Failed").slice(1),
    );

    await importAgain(first);
    await importAnother(first);

    expect(rowNames(second)).toEqual(["One", "Two", "failed", "Three"]);
    expect(second.dictionaries[0]!.id).toBe(first.dictionaries[0]!.id);
  });

  it("has the place and the enablement there also when the Dictionary list cannot be saved (STORE-24)", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    await setEnabled(first, ids[0]!, false);
    first.storage.failWrites(new Error("disk"));

    await importAgain(first);

    const next = first.dictionaries[0]!.id;
    expect(first.dictionaryStore.ids).toEqual([ids[1], next]);
    expect(await storedEntries(second)).toMatchObject([
      { id: ids[0] },
      { id: ids[1] },
    ]);
    // Also once the other tab has read it all again.
    await importAnother(first);
    expect(second.dictionaries).toMatchObject([
      { id: next, enabled: false },
      { id: ids[1] },
      { name: "Three" },
    ]);
  });

  it("keeps what the other tab changes of it before the older file has gone (STORE-22)", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    const letGo = holdRemovals(first);
    await importAgain(first);
    const next = first.dictionaries[0]!.id;

    await setEnabled(second, next, false);
    await move(second, next, 1);
    letGo();
    await settled();

    const rows = [
      { id: ids[1], enabled: true },
      { id: next, enabled: false },
    ];
    expect(await storedEntries(first)).toEqual(rows);
    expect(first.dictionaries).toMatchObject(rows);
    expect(second.dictionaries).toMatchObject(rows);
  });

  it("keeps such a change also when the older file has gone without the other tab knowing it (STORE-22)", async () => {
    const { first, second } = await inTwoTabs("One");
    const letGo = holdRemovals(first);
    await importAgain(first);
    const next = first.dictionaries[0]!.id;
    second.otherTabs.holdArrivals();
    letGo();
    await settled();

    await setEnabled(second, next, false);

    expect(await storedEntries(first)).toEqual([{ id: next, enabled: false }]);
    expect(first.dictionaries).toMatchObject([{ id: next, enabled: false }]);
  });

  it("leaves nothing when the other tab removes it before the older file has gone (DICT-32)", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    first.dictionaryStore.failRemovals(new Error("disk"));
    await importAgain(first);

    await remove(second, second.dictionaries[0]!.id);

    expect(second.dictionaryStore.ids).toEqual([ids[1]]);
    expect(rowNames(second)).toEqual(["Two"]);
    expect(first.dictionaries).toEqual(second.dictionaries);
    expect(await storedEntries(second)).toEqual([
      { id: ids[1], enabled: true },
    ]);
  });

  it("gets no entry any more once the other tab has replaced it in turn", async () => {
    const { first, second } = await inTwoTabs("One");
    const letGo = holdRemovals(first);
    await importAgain(first);

    await importAgain(second);
    letGo();
    await settled();

    const [{ id: last }] = second.dictionaries as [DictionaryRow];
    expect(first.dictionaryStore.ids).toEqual([last]);
    expect(await storedEntries(first)).toEqual([{ id: last, enabled: true }]);
    expect(first.dictionaries).toEqual(second.dictionaries);
  });

  it("takes the place of a damaged one in both, whose files were picked again (DICT-20)", async () => {
    const { first, second, damaged, two } = await withDamaged();

    await pickAgain(first, damaged, dictionaryNamed("again", "One"));

    const rows = [
      { name: "One", ...IMPORTED, enabled: false },
      { id: two, name: "Two", ...IMPORTED },
    ];
    expect(first.dictionaries).toMatchObject(rows);
    expect(second.dictionaries).toEqual(first.dictionaries);
  });
});

describe("the same dictionary imported in two tabs", () => {
  it("is left once in both: the later import, in the place and as enabled as the earlier one (DICT-31)", async () => {
    const { first, second } = await inTwoTabs();
    await importAgain(first);
    await first.importDictionaries(...dictionaryNamed("two", "Two"));
    await setEnabled(first, first.dictionaries[0]!.id, false);

    await importAgain(second);

    const next = second.dictionaries[0]!.id;
    expect(next).not.toBe(first.dictionaries[1]!.id);
    expect(second.dictionaries).toMatchObject([
      { id: next, name: "One", enabled: false },
      { name: "Two", enabled: true },
    ]);
    expect(first.dictionaries).toEqual(second.dictionaries);
    expect(first.dictionaryStore.ids).toHaveLength(2);
  });

  it("comes last and enabled when the other tab has removed the earlier one, also without this one knowing it (DICT-32)", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    const [one, two] = ids as [string, string];
    await setEnabled(first, one, false);
    second.otherTabs.holdArrivals();
    await remove(first, one);

    await importAgain(second);

    const next = second.dictionaries[1]!.id;
    const rows = [
      { id: two, enabled: true },
      { id: next, enabled: true },
    ];
    expect(second.dictionaries).toMatchObject(rows);
    expect(await storedEntries(second)).toEqual(rows);
    expect(first.dictionaries).toMatchObject(rows);
  });
});
