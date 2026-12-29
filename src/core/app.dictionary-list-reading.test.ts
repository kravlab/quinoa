// When a tab reads the Dictionary list again and what it does then, through the app
// (STORE-23).
import { describe, expect, it, vi } from "vitest";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { storedEntries, storeEntries } from "./testing/dictionary-entries.ts";
import { FakeAppStorage } from "./testing/fake-app-storage.ts";
import type { FakeDictionaryPool } from "./testing/fake-dictionary-pool.ts";
import { FakeDictionaryStore } from "./testing/fake-dictionary-store.ts";
import { rowNames, runSettled } from "./testing/managed-dictionaries.ts";
import {
  holdOldAnswer,
  holdRemovals,
  inTwoTabs,
  listsOf,
  startTab,
} from "./testing/open-tabs.ts";
import { dictionaryNamed } from "./testing/picked-dictionaries.ts";
import { remove, setEnabled } from "./testing/row-commands.ts";

describe("a tab that does not hear of the changes of another one, as when the browser has frozen it", () => {
  it("shows them once it is visible, and also after it has heard of them late", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    const letArrive = second.otherTabs.holdArrivals();
    await remove(first, ids[0]!);
    await first.importDictionaries(...dictionaryNamed("three", "Three"));
    expect(rowNames(second)).toEqual(["One", "Two"]);

    second.app.pageVisible();
    await settled();

    expect(rowNames(second)).toEqual(["Two", "Three"]);
    letArrive();
    await settled();
    expect(second.dictionaries).toEqual(first.dictionaries);
  });

  it("shows them after a change of its own, whose write finds them", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two", "Three");
    const [one, two] = ids as [string, string];
    second.otherTabs.holdArrivals();
    await remove(first, one);
    await first.importDictionaries(...dictionaryNamed("four", "Four"));

    await setEnabled(second, two, false);

    expect(rowNames(second)).toEqual(["Two", "Three", "Four"]);
    expect(second.dictionaries).toEqual(first.dictionaries);
  });
});

describe("a tab that starts while another one changes the Dictionary list", () => {
  /**
   * One more tab that has opened the pool, but reads the Dictionary list only when
   * the function is called.
   */
  async function startingBeside(first: AppHarness, pool: FakeDictionaryPool) {
    const letGo = first.storage.holdOpen();
    const tab = startTab(first, pool);
    await settled();
    return { tab, letGo };
  }

  it("lists what that has removed and imported meanwhile", async () => {
    const { pool, first, ids } = await inTwoTabs("One", "Two");
    const { tab, letGo } = await startingBeside(first, pool);
    await remove(first, ids[0]!);
    await first.importDictionaries(...dictionaryNamed("three", "Three"));

    letGo();
    await settled();

    expect(rowNames(tab)).toEqual(["Two", "Three"]);
    expect(tab.dictionaries).toEqual(first.dictionaries);
    expect(await storedEntries(tab)).toMatchObject([{ id: ids[1] }, {}]);
  });

  it("does not take the older one of a replacement for the later import (DICT-31)", async () => {
    const { pool, first, ids } = await inTwoTabs("One", "Two");
    const letRemove = holdRemovals(first);
    await first.importDictionaries(...dictionaryNamed("again", "One"));
    const next = first.dictionaries[0]!.id;
    const { tab, letGo } = await startingBeside(first, pool);
    letRemove();
    await settled();
    expect(first.dictionaryStore.ids).toEqual([ids[1], next]);

    letGo();
    await settled();

    expect(tab.dictionaryStore.ids).toEqual([ids[1], next]);
    expect(tab.dictionaries).toEqual(first.dictionaries);
    expect(await storedEntries(tab)).toEqual([
      { id: next, enabled: true },
      { id: ids[1], enabled: true },
    ]);
  });
});

describe("a change that a tab makes while it reads the Dictionary list again", () => {
  it("is not undone by the older answer when it is an import, also one that cannot be saved (STORE-24)", async () => {
    const { first } = await inTwoTabs("One");
    const letGo = await holdOldAnswer(first);
    first.storage.failWrites(new Error("disk"));
    first.app.pageVisible();
    await first.importDictionaries(...dictionaryNamed("two", "Two"));
    const lists = listsOf(first);

    letGo();
    await settled();

    expect(rowNames(first)).toEqual(["One", "Two"]);
    expect(lists).toHaveLength(1);
  });

  it("is not undone by the older answer when it is a removal, also one that cannot be saved (STORE-24)", async () => {
    const { first, ids } = await inTwoTabs("One", "Two");
    const letGo = await holdOldAnswer(first);
    first.storage.failWrites(new Error("disk"));
    first.app.pageVisible();
    await remove(first, ids[0]!);
    const lists = listsOf(first);

    letGo();
    await settled();

    expect(rowNames(first)).toEqual(["Two"]);
    expect(lists).toHaveLength(1);
  });

  it("is not undone by the older answer when it disables a dictionary", async () => {
    const { first, ids } = await inTwoTabs("One");
    const letGo = first.storage.holdReads();
    first.app.pageVisible();
    await settled();
    await setEnabled(first, ids[0]!, false);
    const lists = listsOf(first);

    letGo();
    await settled();

    expect(first.dictionaries).toMatchObject([{ enabled: false }]);
    expect(lists).toHaveLength(1);
  });

  it("is not listed as imported before the import has ended, nor when that was cancelled (DICT-7)", async () => {
    const { first } = await inTwoTabs("One");
    const { dictionaryStore } = first;
    const importFile = dictionaryStore.import.bind(dictionaryStore);
    // The pool has it, but the answer does not come.
    vi.spyOn(dictionaryStore, "import").mockImplementation(async (...args) => {
      await importFile(...args);
      return new Promise(() => {});
    });
    await first.importDictionaries(...dictionaryNamed("two", "Two"));
    const { id } = first.dictionaries[1]!;
    expect(dictionaryStore.ids).toContain(id);

    first.app.pageVisible();
    await settled();

    expect(first.dictionaries).toMatchObject([{}, { id, state: "importing" }]);
    await runSettled(first, {
      id: "dict.cancel-import",
      args: { dictionary: id },
    });
    first.app.pageVisible();
    await settled();
    expect(rowNames(first)).toEqual(["One"]);
  });
});

describe("reading the Dictionary list again", () => {
  it("writes nothing and tells the other tabs nothing", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    // An entry less, as an operation leaves it that was cut short.
    await storeEntries(first, [{ id: ids[1]!, enabled: true }]);
    const writes = { ...first.storage.writes };
    const sends = [first, second].map(({ otherTabs }) =>
      vi.spyOn(otherTabs, "send"),
    );

    second.app.pageVisible();
    await settled();

    expect(rowNames(second)).toEqual(["Two", "One"]);
    expect(first.storage.writes).toEqual(writes);
    for (const send of sends) expect(send).not.toHaveBeenCalled();
  });

  it("is done once more for all that is asked for while it runs", async () => {
    const { second } = await inTwoTabs("One");
    const lists = vi.spyOn(second.dictionaryStore, "list");
    const letGo = second.dictionaryStore.holdLists();
    second.app.pageVisible();
    await settled();
    expect(lists).toHaveBeenCalledTimes(1);

    second.app.pageVisible();
    second.app.pageVisible();
    await settled();
    expect(lists).toHaveBeenCalledTimes(1);
    letGo();
    await settled();

    expect(lists).toHaveBeenCalledTimes(2);
  });

  it("is no failure once a newer version of the app has the storage (BUILD-14)", async () => {
    const { first } = await inTwoTabs("One");
    void new FakeAppStorage({ newerThan: first.storage }).open();
    await settled();
    expect(first.reloads).toBe(1);

    // The page lives on for a moment.
    first.app.pageVisible();
    await settled();

    expect(rowNames(first)).toEqual(["One"]);
    expect(first.logger.entries).toEqual([]);
  });

  it("is not done while the pool is unavailable (STORE-19)", async () => {
    const dictionaryStore = new FakeDictionaryStore();
    dictionaryStore.failOpen(new Error("in use"));
    const tab = new AppHarness({ dictionaryStore });
    await settled();
    const lists = vi.spyOn(dictionaryStore, "list");

    tab.app.pageVisible();
    await settled();

    expect(lists).not.toHaveBeenCalled();
    expect(tab.dictionaries).toEqual([]);
    expect(tab.logger.entries).toHaveLength(1);
  });
});
