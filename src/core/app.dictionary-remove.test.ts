// Removing an imported dictionary, through the app (DICT-32).
import { describe, expect, it, vi } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { clickWord, tabsOf } from "./testing/clicked-word.ts";
import { storedEntries } from "./testing/dictionary-entries.ts";
import {
  nextVisit,
  rowNames,
  runSettled,
  tabNames,
  withDictionaries,
} from "./testing/managed-dictionaries.ts";
import { dictionaryNamed, IMPORTED } from "./testing/picked-dictionaries.ts";

/** Removes a dictionary as its row does. */
const remove = (harness: AppHarness, dictionary: string) =>
  runSettled(harness, { id: "dict.remove", args: { dictionary } });

describe("dict.remove", () => {
  it("takes the row and the Tab away and cancels the lookup, which leaves no trace (ARCH-23)", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const letGo = harness.dictionaryStore.holdFinds();
    clickWord(harness, "panic");
    const [gone] = tabsOf(harness);

    await remove(harness, ids[0]!);
    letGo();
    await settled();

    expect(rowNames(harness)).toEqual(["Two"]);
    expect(tabNames(harness)).toEqual(["Two"]);
    expect(read(gone!.lookup)).toEqual({ kind: "running" });
    expect(harness.logger.entries).toEqual([]);
  });

  it("deletes the file and the entry of the dictionary, and of no other (DICT-32)", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids as [string, string];

    await remove(harness, one);

    expect(harness.dictionaryStore.ids).toEqual([two]);
    expect(await storedEntries(harness)).toEqual([{ id: two, enabled: true }]);
    expect(rowNames(await nextVisit(harness))).toEqual(["Two"]);
  });

  it("is an unexpected error when the file cannot be deleted, and the row is back at once as it was (DICT-32, ERR-14)", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const entries = [
      { id: ids[0]!, enabled: false },
      { id: ids[1]!, enabled: true },
    ];
    await runSettled(harness, {
      id: "dict.set-enabled",
      args: { dictionary: ids[0]!, enabled: false },
    });
    const cause = new Error("disk");
    harness.dictionaryStore.failRemovals(cause);

    await remove(harness, ids[0]!);

    const report = { code: "app.unexpected-error", params: {} };
    expect(harness.notices).toEqual([report]);
    expect(harness.logger.entries).toEqual([
      { ...report, level: "error", cause },
    ]);
    const rows = [
      { name: "One", state: "imported", enabled: false },
      { name: "Two", state: "imported", enabled: true },
    ];
    expect(harness.dictionaries).toMatchObject(rows);
    expect(await storedEntries(harness)).toEqual(entries);
    expect((await nextVisit(harness)).dictionaries).toMatchObject(rows);
  });

  it("is done after all when the store crashes once, which is only logged (ERR-14)", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids as [string, string];
    harness.dictionaryStore.crash();

    await remove(harness, one);

    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toMatchObject([
      { code: "app.unexpected-error", cause: { reason: "crashed" } },
    ]);
    expect(harness.dictionaryStore.ids).toEqual([two]);
    expect(await storedEntries(harness)).toEqual([{ id: two, enabled: true }]);
  });

  it("is an unexpected error when the store crashes again, after which the dictionary is back with its Tab and all are searched (DICT-32)", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const { dictionaryStore } = harness;
    const removeFile = dictionaryStore.remove.bind(dictionaryStore);
    const crashing = vi
      .spyOn(dictionaryStore, "remove")
      .mockImplementation((id) => {
        dictionaryStore.crash();
        return removeFile(id);
      });

    await remove(harness, ids[0]!);

    expect(crashing).toHaveBeenCalledTimes(2);
    const report = { code: "app.unexpected-error", params: {} };
    expect(harness.notices).toEqual([report]);
    expect(harness.logger.entries).toMatchObject([
      { ...report, cause: { reason: "crashed" } },
      { ...report, cause: { reason: "crashed" } },
    ]);
    expect(await storedEntries(harness)).toEqual(
      ids.map((id) => ({ id, enabled: true })),
    );
    clickWord(harness, "panic");
    await settled();
    expect(tabNames(harness)).toEqual(["One", "Two"]);
    expect(tabsOf(harness).map(({ lookup }) => read(lookup))).toEqual([
      { kind: "not-found" },
      { kind: "not-found" },
    ]);
    expect(harness.dictionaryStore.ids).toEqual(ids);
    expect(rowNames(await nextVisit(harness))).toEqual(["One", "Two"]);
  });

  it("removes one that was found damaged at the start (DICT-20)", async () => {
    const { harness: first, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids as [string, string];
    first.dictionaryStore.damage(one);
    const second = await nextVisit(first);
    expect(second.dictionaries).toMatchObject([{ state: "damaged" }, {}]);

    await remove(second, one);

    expect(rowNames(second)).toEqual(["Two"]);
    expect(second.dictionaryStore.ids).toEqual([two]);
    expect(await storedEntries(second)).toEqual([{ id: two, enabled: true }]);
  });

  it("removes one that a search found damaged, with its Tab (DICT-20)", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids as [string, string];
    harness.dictionaryStore.damage(one);
    clickWord(harness, "panic");
    await settled();
    expect(harness.dictionaries).toMatchObject([
      { state: "imported", damaged: { code: "dict.damaged" } },
      IMPORTED,
    ]);

    await remove(harness, one);

    expect(rowNames(harness)).toEqual(["Two"]);
    expect(tabNames(harness)).toEqual(["Two"]);
    expect(harness.dictionaryStore.ids).toEqual([two]);
    expect(await storedEntries(harness)).toEqual([{ id: two, enabled: true }]);
  });

  it("holds for one imported before the Dictionary list was read (STORE-10)", async () => {
    const { harness: first, ids } = await withDictionaries("One");
    const { storage, dictionaryStore, idGenerator } = first;
    const letGo = storage.holdOpen();
    const second = new AppHarness({ storage, dictionaryStore, idGenerator });
    await second.importDictionaries(...dictionaryNamed("Two", "Two"));
    const [two] = second.dictionaries.map(({ id }) => id);

    await remove(second, two!);
    letGo();
    await settled();

    expect(rowNames(second)).toEqual(["One"]);
    expect(dictionaryStore.ids).toEqual(ids);
    expect(await storedEntries(second)).toEqual([
      { id: ids[0], enabled: true },
    ]);
  });

  it.each([
    { what: "the row of a failed import", name: "failed" },
    { what: "the row of a running import", name: "running" },
    { what: "no row at all", name: "none" },
  ])("does nothing for $what", async ({ name }) => {
    const { harness, ids } = await withDictionaries("One");
    const letGo = harness.dictionaryStore.holdImports(0.5);
    await harness.importDictionaries(
      ...dictionaryNamed("failed", "Failed").slice(1),
      ...dictionaryNamed("running", "Running"),
    );
    const { dictionaries: before } = harness;
    const { dictionaryList: writes } = harness.storage.writes;
    expect(before).toMatchObject([
      IMPORTED,
      { name: "failed", state: "failed" },
      { name: "running", state: "importing" },
    ]);
    const row = before.find((one) => one.name === name);

    await remove(harness, row?.id ?? "no such id");

    expect(harness.dictionaries).toBe(before);
    expect(harness.storage.writes.dictionaryList).toBe(writes);
    expect(harness.dictionaryStore.ids).toEqual(ids);
    letGo();
    await settled();
    expect(rowNames(harness)).toEqual(["One", "failed", "Running"]);
  });

  it("removes a disabled one (DICT-25)", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids as [string, string];
    await runSettled(harness, {
      id: "dict.set-enabled",
      args: { dictionary: one, enabled: false },
    });

    await remove(harness, one);

    expect(rowNames(harness)).toEqual(["Two"]);
    expect(harness.dictionaryStore.ids).toEqual([two]);
    expect(await storedEntries(harness)).toEqual([{ id: two, enabled: true }]);
  });
});
