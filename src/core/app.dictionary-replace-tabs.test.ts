// Importing a dictionary that another tab has imported meanwhile, which this tab
// does not list, through the app (DICT-2, DICT-31).
import { describe, expect, it, vi } from "vitest";
import type { DictionaryRow } from "./dictionaries/dictionary-list.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { storedEntries } from "./testing/dictionary-entries.ts";
import { FakeDictionaryPool } from "./testing/fake-dictionary-pool.ts";
import { FakeDictionaryStore } from "./testing/fake-dictionary-store.ts";
import { dictionaryNamed } from "./testing/picked-dictionaries.ts";

/** One more tab of the user whose tab `harness` is, or a later visit. */
async function openTab(
  { storage, clock, idGenerator }: AppHarness,
  pool: FakeDictionaryPool,
): Promise<AppHarness> {
  const tab = new AppHarness({
    storage,
    clock,
    idGenerator,
    dictionaryStore: new FakeDictionaryStore(pool),
  });
  await settled();
  return tab;
}

/** Two open tabs without dictionaries, and the pool that they share. */
async function inTwoTabs() {
  const pool = new FakeDictionaryPool();
  const first = await openTab(new AppHarness(), pool);
  const second = await openTab(first, pool);
  return { pool, first, second };
}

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
