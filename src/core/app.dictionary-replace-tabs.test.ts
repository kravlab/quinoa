// Importing a dictionary that another tab has imported meanwhile, which this tab
// does not list, through the app (DICT-2, DICT-31).
import { describe, expect, it, vi } from "vitest";
import type { DictionaryRow } from "./dictionaries/dictionary-list.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { storedEntries } from "./testing/dictionary-entries.ts";
import { FakeDictionaryStore } from "./testing/fake-dictionary-store.ts";
import { rowNames, runSettled } from "./testing/managed-dictionaries.ts";
import { inTwoTabs, openTab } from "./testing/open-tabs.ts";
import { dictionaryNamed } from "./testing/picked-dictionaries.ts";

describe("an import of a dictionary that another tab has imported", () => {
  it("is the one that is left for the next visit", async () => {
    const { pool, first, second } = await inTwoTabs();
    await first.importDictionaries(...dictionaryNamed("one", "One"));
    await second.importDictionaries(...dictionaryNamed("again", "One"));
    const [{ id }] = second.dictionaries as [DictionaryRow];

    const third = await openTab(second, pool);

    expect(third.dictionaries).toMatchObject([{ id, state: "imported" }]);
    expect(third.dictionaryStore.ids).toEqual([id]);
    expect(await storedEntries(third)).toEqual([{ id, enabled: true }]);
    expect(second.logger.entries).toEqual([]);
  });

  it("gets the place and the enablement that the other tab has given that one (DICT-31)", async () => {
    const { pool, first, second } = await inTwoTabs();
    await first.importDictionaries(...dictionaryNamed("one", "One"));
    await first.importDictionaries(...dictionaryNamed("two", "Two"));
    const [one, two] = first.dictionaries.map(({ id }) => id);
    await runSettled(first, {
      id: "dict.set-enabled",
      args: { dictionary: one!, enabled: false },
    });

    await second.importDictionaries(...dictionaryNamed("again", "One"));

    const [{ id }] = second.dictionaries as [DictionaryRow];
    expect(await storedEntries(second)).toEqual([
      { id, enabled: false },
      { id: two, enabled: true },
    ]);
    expect((await openTab(second, pool)).dictionaries).toMatchObject([
      { id, name: "One", enabled: false },
      { id: two, enabled: true },
    ]);
  });

  it("gets them also when nothing can be written any more after the first write", async () => {
    const { pool, first, second } = await inTwoTabs();
    await first.importDictionaries(...dictionaryNamed("one", "One"));
    await first.importDictionaries(...dictionaryNamed("two", "Two"));
    const { storage } = second;
    const letGo = storage.holdWrites();
    await second.importDictionaries(...dictionaryNamed("again", "One"));
    storage.failWrites(new Error("As after the end of the page."));
    letGo();
    await settled();
    storage.restore();

    const third = await openTab(second, pool);

    expect(rowNames(third)).toEqual(["One", "Two"]);
  });

  it("is what the next visit lists, in the place and as enabled as the older one, when the page ends before that one is deleted", async () => {
    const { pool, first, second } = await inTwoTabs("One", "Two");
    const [one, two] = first.dictionaries.map(({ id }) => id);
    await runSettled(first, {
      id: "dict.set-enabled",
      args: { dictionary: one!, enabled: false },
    });
    vi.spyOn(second.dictionaryStore, "remove").mockReturnValue(
      new Promise(() => {}),
    );
    await second.importDictionaries(...dictionaryNamed("again", "One"));
    const [{ id }] = second.dictionaries as [DictionaryRow];
    expect(second.dictionaryStore.ids).toEqual([one, two, id]);
    second.otherTabs.close();
    second.dictionaryStore.close();

    const next = await openTab(second, pool);

    const entries = [
      { id, enabled: false },
      { id: two, enabled: true },
    ];
    expect(next.dictionaries).toMatchObject(entries);
    expect(next.dictionaryStore.ids).toEqual([two, id]);
    expect(await storedEntries(next)).toEqual(entries);
  });

  it("stays disabled when the user has disabled it before the Dictionary list is read (DICT-25)", async () => {
    const { pool, first } = await inTwoTabs();
    const { storage, clock, idGenerator } = first;
    const letGo = storage.holdOpen();
    const dictionaryStore = new FakeDictionaryStore(pool);
    const second = new AppHarness({
      storage,
      clock,
      idGenerator,
      dictionaryStore,
    });
    await settled();
    await first.importDictionaries(...dictionaryNamed("one", "One"));
    await second.importDictionaries(...dictionaryNamed("again", "One"));
    const [{ id }] = second.dictionaries as [DictionaryRow];
    await runSettled(second, {
      id: "dict.set-enabled",
      args: { dictionary: id, enabled: false },
    });

    letGo();
    await settled();

    expect(await storedEntries(second)).toEqual([{ id, enabled: false }]);
    expect(dictionaryStore.ids).toEqual([id]);
  });

  it("is reported when a file of that one cannot be deleted, while the others go (ERR-14)", async () => {
    const { first, second } = await inTwoTabs();
    const { dictionaryStore } = second;
    // The first tab leaves two files, as it cannot delete the older one either.
    first.dictionaryStore.failRemovals(new Error("disk"));
    await first.importDictionaries(...dictionaryNamed("one", "One"));
    const [{ id: stuck }] = first.dictionaries as [DictionaryRow];
    await first.importDictionaries(...dictionaryNamed("again", "One"));
    expect(dictionaryStore.ids).toHaveLength(2);
    const cause = new Error("held");
    const removeFile = dictionaryStore.remove.bind(dictionaryStore);
    vi.spyOn(dictionaryStore, "remove").mockImplementation((id) =>
      id === stuck ? Promise.reject(cause) : removeFile(id),
    );

    await second.importDictionaries(...dictionaryNamed("again", "One"));

    const [{ id }] = second.dictionaries as [DictionaryRow];
    expect(dictionaryStore.ids).toEqual([stuck, id]);
    const report = { code: "app.unexpected-error", params: {} };
    expect(second.notices).toEqual([report]);
    expect(second.logger.entries).toEqual([
      { ...report, level: "error", cause },
    ]);
  });
});
