// Enabling and ordering the imported dictionaries, through the app (DICT-25).
import { describe, expect, it } from "vitest";
import type { CommandArgs } from "./commands.ts";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { clickWord, tabsOf } from "./testing/clicked-word.ts";
import { storedEntries, storeEntries } from "./testing/dictionary-entries.ts";
import {
  nextVisit,
  rowNames,
  runSettled,
  tabNames,
  withDictionaries,
} from "./testing/managed-dictionaries.ts";
import { dictionaryNamed, IMPORTED } from "./testing/picked-dictionaries.ts";

/** Enables or disables a dictionary as its row does. */
const setEnabled = (
  harness: AppHarness,
  args: CommandArgs["dict.set-enabled"],
) => runSettled(harness, { id: "dict.set-enabled", args });

/** Moves a dictionary as its row does. */
const move = (harness: AppHarness, args: CommandArgs["dict.move"]) =>
  runSettled(harness, { id: "dict.move", args });

describe("dict.set-enabled", () => {
  it("takes the Tab of a disabled dictionary away at once, and remembers it (DICT-25, STORE-10)", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids as [string, string];
    clickWord(harness, "panic");
    expect(tabNames(harness)).toEqual(["One", "Two"]);

    await setEnabled(harness, { dictionary: one, enabled: false });

    expect(tabNames(harness)).toEqual(["Two"]);
    expect(harness.dictionaries).toMatchObject([
      { id: one, state: "imported", enabled: false },
      { id: two, state: "imported", enabled: true },
    ]);
    expect(await storedEntries(harness)).toEqual([
      { id: one, enabled: false },
      { id: two, enabled: true },
    ]);
  });

  it("gives a dictionary disabled at an earlier visit its Tab in its place, where the Word is looked up", async () => {
    const { harness: first, ids } = await withDictionaries("One", "Two");
    await setEnabled(first, { dictionary: ids[0]!, enabled: false });
    const second = await nextVisit(first);
    clickWord(second, "panic");
    expect(second.dictionaries).toMatchObject([{ enabled: false }, IMPORTED]);
    expect(tabNames(second)).toEqual(["Two"]);

    await setEnabled(second, { dictionary: ids[0]!, enabled: true });

    expect(tabNames(second)).toEqual(["One", "Two"]);
    expect(read(tabsOf(second)[0]!.lookup)).toEqual({ kind: "not-found" });
  });

  it("holds for a dictionary imported before the Dictionary list was read (STORE-10)", async () => {
    const { harness: first, ids } = await withDictionaries("One");
    const { storage, dictionaryStore, idGenerator } = first;
    const letGo = storage.holdOpen();
    const second = new AppHarness({ storage, dictionaryStore, idGenerator });
    await second.importDictionaries(...dictionaryNamed("Two", "Two"));
    const [two] = second.dictionaries.map(({ id }) => id);

    await setEnabled(second, { dictionary: two!, enabled: false });
    letGo();
    await settled();

    expect(await storedEntries(second)).toEqual([
      { id: ids[0], enabled: true },
      { id: two, enabled: false },
    ]);
  });

  it("writes nothing when the dictionary is so already", async () => {
    const { harness, ids } = await withDictionaries("One");
    const [before, { dictionaryList: writes }] = [
      harness.dictionaries,
      harness.storage.writes,
    ];

    await setEnabled(harness, { dictionary: ids[0]!, enabled: true });

    expect(harness.storage.writes.dictionaryList).toBe(writes);
    expect(harness.dictionaries).toBe(before);
  });
});

describe("dict.move", () => {
  it("moves the row and the Tab of a dictionary to the place, and remembers it (DICT-25, STORE-10)", async () => {
    const { harness, ids } = await withDictionaries("One", "Two", "Three");
    const [one, two, three] = ids;
    clickWord(harness, "panic");

    await move(harness, { dictionary: three!, place: 1 });

    expect(rowNames(harness)).toEqual(["One", "Three", "Two"]);
    expect(tabNames(harness)).toEqual(["One", "Three", "Two"]);
    expect(await storedEntries(harness)).toEqual([
      { id: one, enabled: true },
      { id: three, enabled: true },
      { id: two, enabled: true },
    ]);
  });

  it("counts imported dictionaries only, and leaves the other rows where they are", async () => {
    const { harness } = await withDictionaries("One");
    await harness.importDictionaries(
      ...dictionaryNamed("failed", "Failed").slice(1),
      ...dictionaryNamed("Two", "Two"),
      ...dictionaryNamed("Three", "Three"),
    );
    await settled();
    expect(rowNames(harness)).toEqual(["One", "failed", "Two", "Three"]);
    const [one] = harness.dictionaries;

    await move(harness, { dictionary: one!.id, place: 1 });

    expect(rowNames(harness)).toEqual(["Two", "failed", "One", "Three"]);
  });

  it("holds for dictionaries imported before the Dictionary list was read (STORE-10)", async () => {
    const { harness: first, ids } = await withDictionaries("One");
    const { storage, dictionaryStore, idGenerator } = first;
    const letGo = storage.holdOpen();
    const second = new AppHarness({ storage, dictionaryStore, idGenerator });
    await second.importDictionaries(...dictionaryNamed("Two", "Two"));
    await second.importDictionaries(...dictionaryNamed("Three", "Three"));
    const [two, three] = second.dictionaries.map(({ id }) => id);

    await move(second, { dictionary: three!, place: 0 });
    letGo();
    await settled();

    expect(rowNames(second)).toEqual(["One", "Three", "Two"]);
    expect(await storedEntries(second)).toMatchObject([
      { id: ids[0] },
      { id: three },
      { id: two },
    ]);
  });

  it("leaves an entry without its dictionary where it is (STORE-19)", async () => {
    const { harness: first, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids.map((id) => ({ id, enabled: true }));
    const away = { id: "id of a missing dictionary", enabled: false };
    await storeEntries(first, [one!, away, two!]);
    const second = await nextVisit(first);

    await move(second, { dictionary: two!.id, place: 0 });

    expect(await storedEntries(second)).toEqual([two, away, one]);
  });

  it.each([
    { place: -1, names: ["Two", "One", "Three"] },
    { place: 3, names: ["One", "Three", "Two"] },
  ])("takes the nearest place there is for $place", async (each) => {
    const { harness, ids } = await withDictionaries("One", "Two", "Three");

    await move(harness, { dictionary: ids[1]!, place: each.place });

    expect(rowNames(harness)).toEqual(each.names);
  });

  it.each([
    { what: "a dictionary to its own place", name: "Two", place: 1 },
    { what: "the last one beyond the end", name: "Two", place: 9 },
    { what: "a row that is no dictionary yet", name: "failed", place: 0 },
    { what: "no row at all", name: "none", place: 0 },
  ])("writes nothing for $what", async ({ name, place }) => {
    const { harness } = await withDictionaries("One", "Two");
    await harness.importDictionaries(
      ...dictionaryNamed("failed", "Failed").slice(1),
    );
    const { dictionaries: before } = harness;
    const { dictionaryList: writes } = harness.storage.writes;
    const row = before.find((one) => one.name === name);

    await move(harness, { dictionary: row?.id ?? "no such id", place });

    expect(harness.storage.writes.dictionaryList).toBe(writes);
    expect(harness.dictionaries).toBe(before);
  });
});
