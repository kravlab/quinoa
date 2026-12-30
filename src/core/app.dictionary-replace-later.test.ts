// Replacing a dictionary when its older file is still there, or not listed yet,
// through the app (DICT-31).
import { describe, expect, it, vi } from "vitest";
import type { DictionaryRow } from "./dictionaries/dictionary-list.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { storedEntries, storeEntries } from "./testing/dictionary-entries.ts";
import {
  nextVisit,
  runSettled,
  withDictionaries,
} from "./testing/managed-dictionaries.ts";
import { holdRemovals } from "./testing/open-tabs.ts";
import { dictionaryNamed } from "./testing/picked-dictionaries.ts";

/**
 * The app with a disabled "One" before "Two", where "One" was replaced, but its
 * older file could not be deleted; the next removal can.
 */
async function withOlderFile() {
  const { harness, ids } = await withDictionaries("One", "Two");
  const [one, two] = ids as [string, string];
  await runSettled(harness, {
    id: "dict.set-enabled",
    args: { dictionary: one, enabled: false },
  });
  harness.dictionaryStore.failRemovals(new Error("disk"));
  await harness.importDictionaries(...dictionaryNamed("again", "One"));
  harness.dictionaryStore.restore();
  const next = harness.dictionaries[0]!.id;
  expect(harness.dictionaryStore.ids).toEqual([one, two, next]);
  return { harness, one, two, next };
}

describe("an import that ends before the Dictionary list is read", () => {
  /**
   * A later visit with "One", which is enabled or not, and "Two" stored, that has
   * imported "One" again before it lists them, which `letGo` has it do.
   */
  async function withEarlyImport(enabled: boolean) {
    const { harness: first, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids as [string, string];
    await storeEntries(first, [
      { id: one, enabled },
      { id: two, enabled: true },
    ]);
    const { storage, dictionaryStore, idGenerator } = first;
    const letGo = storage.holdOpen();
    const second = new AppHarness({ storage, dictionaryStore, idGenerator });
    await second.importDictionaries(...dictionaryNamed("again", "One"));
    return { second, one, two, letGo };
  }

  it("deletes nothing before the stored one is listed, which gives it its place", async () => {
    const { second, one, two } = await withEarlyImport(false);
    const [{ id: next }] = second.dictionaries as [DictionaryRow];

    expect(second.dictionaryStore.ids).toEqual([one, two, next]);
  });

  it("replaces the stored dictionary as soon as that is listed", async () => {
    const { second, two, letGo } = await withEarlyImport(false);
    const [{ id: next }] = second.dictionaries as [DictionaryRow];

    letGo();
    await settled();

    expect(second.dictionaries).toMatchObject([
      { id: next, enabled: false },
      { id: two, enabled: true },
    ]);
    expect(second.dictionaryStore.ids).toEqual([two, next]);
    expect(await storedEntries(second)).toEqual([
      { id: next, enabled: false },
      { id: two, enabled: true },
    ]);
  });

  it("gets no entry beside that of the stored one, so that a later visit can finish it", async () => {
    const { second, one, two, letGo } = await withEarlyImport(false);
    const { storage, dictionaryStore, idGenerator } = second;
    const [{ id: next }] = second.dictionaries as [DictionaryRow];
    // As when the page ends before the older file is deleted.
    const removals = vi
      .spyOn(dictionaryStore, "remove")
      .mockReturnValue(new Promise(() => {}));
    letGo();
    await settled();
    expect(await storedEntries(second)).toEqual([
      { id: one, enabled: false },
      { id: two, enabled: true },
    ]);
    removals.mockRestore();

    const third = new AppHarness({ storage, dictionaryStore, idGenerator });
    await settled();

    expect(third.dictionaries).toMatchObject([
      { id: next, enabled: false },
      { id: two, enabled: true },
    ]);
    expect(dictionaryStore.ids).toEqual([two, next]);
  });

  it("replaces it together with an earlier import whose file is still there", async () => {
    const { second, two, letGo } = await withEarlyImport(true);
    second.dictionaryStore.failRemovals(new Error("disk"));
    await second.importDictionaries(...dictionaryNamed("again", "One"));
    expect(second.dictionaryStore.ids).toHaveLength(4);
    second.dictionaryStore.restore();
    const [{ id: last }] = second.dictionaries as [DictionaryRow];

    letGo();
    await settled();

    expect(second.dictionaries).toMatchObject([{ id: last }, { id: two }]);
    expect(second.dictionaryStore.ids).toEqual([two, last]);
    expect(await storedEntries(second)).toEqual([
      { id: last, enabled: true },
      { id: two, enabled: true },
    ]);
  });

  it("stays disabled when the user has disabled it by then (DICT-25)", async () => {
    const { second, two, letGo } = await withEarlyImport(true);
    const [{ id: next }] = second.dictionaries as [DictionaryRow];
    await runSettled(second, {
      id: "dict.set-enabled",
      args: { dictionary: next, enabled: false },
    });

    letGo();
    await settled();

    expect(second.dictionaries).toMatchObject([
      { id: next, enabled: false },
      { id: two, enabled: true },
    ]);
    expect(await storedEntries(second)).toEqual([
      { id: next, enabled: false },
      { id: two, enabled: true },
    ]);
  });
});

describe("a replacement whose older file is still there", () => {
  it("is finished at the next start, which never lists the older one", async () => {
    const { harness: first, two, next } = await withOlderFile();
    const { storage, dictionaryStore, idGenerator } = first;
    const second = new AppHarness({ storage, dictionaryStore, idGenerator });
    const lists: (readonly DictionaryRow[])[] = [];
    second.app.dictionaries.list.subscribe((list) => lists.push(list));

    await settled();

    expect(lists).toMatchObject([
      [],
      [
        { id: next, name: "One", state: "imported", enabled: false },
        { id: two, enabled: true },
      ],
    ]);
    expect(dictionaryStore.ids).toEqual([two, next]);
    expect(await storedEntries(second)).toEqual([
      { id: next, enabled: false },
      { id: two, enabled: true },
    ]);
    expect(second.logger.entries).toEqual([]);
  });

  it("is finished also when the store names the newer one first", async () => {
    const { harness: first, two, next } = await withOlderFile();
    const { storage, dictionaryStore, idGenerator } = first;
    const pool = await dictionaryStore.list();
    const dictionaries = pool.dictionaries.toReversed();
    vi.spyOn(dictionaryStore, "open").mockResolvedValue({
      ...pool,
      dictionaries,
    });

    const second = new AppHarness({ storage, dictionaryStore, idGenerator });
    await settled();

    expect(second.dictionaries).toMatchObject([
      { id: next, enabled: false },
      { id: two, enabled: true },
    ]);
    expect(dictionaryStore.ids).toEqual([two, next]);
  });

  it("leaves one dictionary when it was replaced several times", async () => {
    const { harness: first, two } = await withOlderFile();
    const { dictionaryStore } = first;
    dictionaryStore.failRemovals(new Error("disk"));
    await first.importDictionaries(...dictionaryNamed("again", "One"));
    expect(dictionaryStore.ids).toHaveLength(4);
    dictionaryStore.restore();

    const second = await nextVisit(first);

    expect(second.dictionaries).toMatchObject([
      { name: "One", enabled: false },
      { id: two },
    ]);
    const [{ id: left }] = second.dictionaries as [DictionaryRow];
    expect(dictionaryStore.ids).toEqual([two, left]);
    expect(await storedEntries(second)).toEqual([
      { id: left, enabled: false },
      { id: two, enabled: true },
    ]);
  });

  it("is finished by the next replacement, with that one", async () => {
    const { harness, two } = await withOlderFile();

    await harness.importDictionaries(...dictionaryNamed("again", "One"));

    const [{ id: last }] = harness.dictionaries as [DictionaryRow];
    expect(harness.dictionaryStore.ids).toEqual([two, last]);
    expect(await storedEntries(harness)).toEqual([
      { id: last, enabled: false },
      { id: two, enabled: true },
    ]);
  });

  it("deletes the one that still has the entry last, so that a later visit can finish it", async () => {
    const { harness, one, two, next } = await withOlderFile();
    const { dictionaryStore } = harness;
    const cause = new Error("disk");
    const removeFile = dictionaryStore.remove.bind(dictionaryStore);
    vi.spyOn(dictionaryStore, "remove").mockImplementation((id) =>
      id === next ? Promise.reject(cause) : removeFile(id),
    );

    await harness.importDictionaries(...dictionaryNamed("again", "One"));

    const [{ id: last }] = harness.dictionaries as [DictionaryRow];
    expect(dictionaryStore.ids).toEqual([one, two, next, last]);
    expect(await storedEntries(harness)).toEqual([
      { id: one, enabled: false },
      { id: two, enabled: true },
    ]);
  });

  it("keeps what the user changes of the newer one until a later visit (STORE-10)", async () => {
    const { harness: first, two, next } = await withOlderFile();
    await runSettled(first, {
      id: "dict.set-enabled",
      args: { dictionary: next, enabled: true },
    });
    await runSettled(first, {
      id: "dict.move",
      args: { dictionary: next, place: 1 },
    });

    const second = await nextVisit(first);

    expect(second.dictionaries).toMatchObject([
      { id: two, enabled: true },
      { id: next, enabled: true },
    ]);
    expect(await storedEntries(second)).toEqual([
      { id: two, enabled: true },
      { id: next, enabled: true },
    ]);
  });

  it("leaves nothing when the newer one is removed (DICT-32)", async () => {
    const { harness, two, next } = await withOlderFile();

    await runSettled(harness, {
      id: "dict.remove",
      args: { dictionary: next },
    });

    expect(harness.dictionaryStore.ids).toEqual([two]);
    expect(await storedEntries(harness)).toEqual([{ id: two, enabled: true }]);
  });

  it("goes on while the older file is still being deleted", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const { dictionaryStore } = harness;
    const letGo = holdRemovals(harness);
    await harness.importDictionaries(...dictionaryNamed("again", "One"));
    await harness.importDictionaries(...dictionaryNamed("again", "One"));
    const [{ id: last }] = harness.dictionaries as [DictionaryRow];
    expect(dictionaryStore.ids).toHaveLength(4);

    letGo();
    await settled();

    expect(dictionaryStore.ids).toEqual([ids[1], last]);
    expect(await storedEntries(harness)).toEqual([
      { id: last, enabled: true },
      { id: ids[1], enabled: true },
    ]);
    expect(harness.logger.entries).toEqual([]);
  });
});
