// A replacement of a dictionary of which the stored Dictionary list says nothing,
// while the older file is still there, through the app (DICT-31, STORE-23).
import { describe, expect, it } from "vitest";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { rowNames } from "./testing/managed-dictionaries.ts";
import { closeTab, inTwoTabs, openTab, startTab } from "./testing/open-tabs.ts";
import { dictionaryNamed } from "./testing/picked-dictionaries.ts";
import { move, setEnabled } from "./testing/row-commands.ts";

/** Imports a dictionary of this name. */
const importNamed = (tab: AppHarness, name: string) =>
  tab.importDictionaries(...dictionaryNamed(name, name));

/**
 * Two tabs that list "Two" before a "One" whose tab could not save its entry and
 * has closed.
 */
async function withUnsaved() {
  const { pool, first, second, ids } = await inTwoTabs("Two");
  const closed = await openTab(first, pool);
  first.storage.failWrites(new Error("disk"));
  await importNamed(closed, "One");
  closeTab(closed);
  first.storage.restore();
  await settled();
  return { pool, first, second, two: ids[0]! };
}

/**
 * The same, but the first tab has imported "One" again since, whose older file it
 * cannot delete.
 */
async function withReplacedUnsaved() {
  const tabs = await withUnsaved();
  tabs.first.dictionaryStore.failRemovals(new Error("disk"));
  await importNamed(tabs.first, "One");
  return { ...tabs, next: tabs.first.dictionaries[1]!.id };
}

describe("a replacement of a dictionary without an entry, whose file is still there", () => {
  it("is listed alone in the other tab, in the place of the older one (STORE-23)", async () => {
    const { second, two, next } = await withReplacedUnsaved();

    expect(second.dictionaries.map(({ id }) => id)).toEqual([two, next]);
  });

  it("is finished at a new start, which leaves the later import (DICT-31)", async () => {
    const { pool, first, second, two, next } = await withReplacedUnsaved();
    for (const open of [first, second]) closeTab(open);

    const later = await openTab(first, pool);

    expect(later.dictionaries.map(({ id }) => id)).toEqual([two, next]);
    expect(later.dictionaryStore.ids).toEqual([two, next]);
  });

  it("is listed alone also when a tab has imported it before its start had ended", async () => {
    const { pool, first } = await withUnsaved();
    const tab = startTab(first, pool);
    const letGo = tab.dictionaryStore.holdLists();
    tab.dictionaryStore.failRemovals(new Error("disk"));
    await settled();
    await importNamed(tab, "One");

    letGo();
    await settled();

    expect(rowNames(tab)).toEqual(["Two", "One"]);
    expect(rowNames(first)).toEqual(["Two", "One"]);
  });

  it("stays disabled in every tab and at a new start, which finishes it, when the user disables it", async () => {
    const { pool, first, second, two, next } = await withReplacedUnsaved();

    await setEnabled(first, next, false);

    const rows = [
      { id: two, enabled: true },
      { id: next, enabled: false },
    ];
    expect(first.dictionaries).toMatchObject(rows);
    expect(second.dictionaries).toMatchObject(rows);
    const later = await openTab(first, pool);
    expect(later.dictionaryStore.ids).toEqual([two, next]);
    expect(later.dictionaries).toMatchObject(rows);
  });

  it("keeps the place that the user moves it to in every tab and at a new start, which finishes it", async () => {
    const { pool, first, second, two, next } = await withReplacedUnsaved();

    await move(first, next, 0);

    const rows = [{ id: next }, { id: two }];
    expect(first.dictionaries).toMatchObject(rows);
    expect(second.dictionaries).toMatchObject(rows);
    const later = await openTab(first, pool);
    expect(later.dictionaryStore.ids).toEqual([two, next]);
    expect(later.dictionaries).toMatchObject(rows);
  });
});
