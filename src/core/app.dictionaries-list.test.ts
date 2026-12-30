// The list of the imported dictionaries and their entries in the Dictionary list,
// through the app (DICT-25, STORE-21).
import { describe, expect, it } from "vitest";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { storedEntries, storeEntries } from "./testing/dictionary-entries.ts";
import { ID_1, ID_2, ID_3 } from "./testing/fake-id-generator.ts";
import { dictionaryNamed, IMPORTED } from "./testing/picked-dictionaries.ts";

/**
 * A first visit that has imported the dictionary "Czech" under the first id; the
 * Dictionary list record has the second one.
 */
async function visitWithCzech(): Promise<AppHarness> {
  const harness = new AppHarness();
  await settled();
  await harness.importDictionaries(...dictionaryNamed("cs-en", "Czech"));
  return harness;
}

/** One more visit of the same user, on what the one before has stored. */
async function nextVisit({
  storage,
  dictionaryStore,
  idGenerator,
}: AppHarness): Promise<AppHarness> {
  const harness = new AppHarness({ storage, dictionaryStore, idGenerator });
  await settled();
  return harness;
}

describe("the list of dictionaries", () => {
  it("has the imported dictionaries at a later visit", async () => {
    const second = await nextVisit(await visitWithCzech());

    expect(second.dictionaries).toEqual([
      { id: ID_1, name: "Czech", ...IMPORTED },
    ]);
  });

  it("starts in the order of the Dictionary list, with a dictionary unknown there last", async () => {
    const first = new AppHarness();
    await settled();
    await first.importDictionaries(
      ...dictionaryNamed("one", "One"),
      ...dictionaryNamed("two", "Two"),
      ...dictionaryNamed("three", "Three"),
    );
    // Three imports take more turns than one wait has.
    await settled();
    await storeEntries(first, [
      { id: ID_3, enabled: false },
      { id: ID_2, enabled: true },
    ]);

    const second = await nextVisit(first);

    expect(second.dictionaries).toEqual([
      { id: ID_3, name: "Three", ...IMPORTED, enabled: false },
      { id: ID_2, name: "Two", ...IMPORTED },
      { id: ID_1, name: "One", ...IMPORTED },
    ]);
  });

  it("has nothing for an entry without its dictionary, as a removal cut short leaves one (DICT-32)", async () => {
    const first = await visitWithCzech();
    await first.dictionaryStore.remove(ID_1);
    expect(await storedEntries(first)).toEqual([{ id: ID_1, enabled: true }]);

    const second = await nextVisit(first);

    expect(second.dictionaries).toEqual([]);
    expect(second.logger.entries).toEqual([]);
  });

  it("has one whose file cannot be opened in its place, marked as damaged, which the log tells (DICT-20)", async () => {
    const first = new AppHarness();
    await settled();
    await first.importDictionaries(
      ...dictionaryNamed("one", "One"),
      ...dictionaryNamed("two", "Two"),
    );
    await settled();
    first.dictionaryStore.damage(ID_1);

    const second = await nextVisit(first);

    const damaged = {
      code: "dict.damaged",
      params: { dictionary: ID_1, name: null },
    };
    expect(second.dictionaries).toEqual([
      { id: ID_1, name: null, state: "damaged", enabled: true, damaged },
      { id: ID_2, name: "Two", ...IMPORTED },
    ]);
    expect(second.logger.entries).toMatchObject([
      { ...damaged, level: "error", cause: { message: "A fake damage." } },
    ]);
    expect(second.notices).toEqual([]);
  });
});

describe("the entry of a dictionary in the Dictionary list", () => {
  it("is added at the end, enabled, once its import has succeeded (STORE-21)", async () => {
    const harness = new AppHarness();
    await settled();
    await harness.importDictionaries(...dictionaryNamed("cs-en", "Czech"));
    expect(await storedEntries(harness)).toEqual([{ id: ID_1, enabled: true }]);
    expect(harness.storage.writes.dictionaryList).toBe(1);
  });

  it("goes behind the others, of which one without its dictionary stays (STORE-19)", async () => {
    const first = await visitWithCzech();
    const away = { id: "id of a missing dictionary", enabled: false };
    await storeEntries(first, [away, { id: ID_1, enabled: false }]);
    const second = await nextVisit(first);

    await second.importDictionaries(...dictionaryNamed("en-cs", "English"));

    // The Dictionary list record has taken the second id.
    expect(await storedEntries(second)).toEqual([
      away,
      { id: ID_1, enabled: false },
      { id: ID_3, enabled: true },
    ]);
  });

  it("joins the stored ones when the import ends before they are read", async () => {
    const { storage, dictionaryStore, idGenerator } = await visitWithCzech();
    const letGo = storage.holdOpen();
    const second = new AppHarness({ storage, dictionaryStore, idGenerator });
    await second.importDictionaries(...dictionaryNamed("en-cs", "English"));
    const imported = { id: ID_3, name: "English", ...IMPORTED };
    expect(second.dictionaries).toEqual([imported]);

    letGo();
    await settled();

    expect(second.dictionaries).toEqual([
      { id: ID_1, name: "Czech", ...IMPORTED },
      imported,
    ]);
    expect(await storedEntries(second)).toEqual([
      { id: ID_1, enabled: true },
      { id: ID_3, enabled: true },
    ]);
  });

  it("can fail to be saved, which leaves the dictionary in the list (STORE-15)", async () => {
    const harness = new AppHarness();
    await settled();
    const cause = new Error("disk");
    harness.storage.failWrites(cause);

    await harness.importDictionaries(...dictionaryNamed("cs-en", "Czech"));

    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "Czech", ...IMPORTED },
    ]);
    expect(harness.logger.entries).toEqual([
      {
        code: "store.state-not-saved",
        level: "error",
        params: { reason: "other" },
        cause,
      },
    ]);
  });

  it("is not needed to list a dictionary while nothing can be saved (STORE-16)", async () => {
    const first = await visitWithCzech();
    first.storage.failOpen(new Error("no database"));

    const second = await nextVisit(first);

    expect(second.dictionaries).toEqual([
      { id: ID_1, name: "Czech", ...IMPORTED },
    ]);
  });
});

describe("a stored dictionary without an entry in the Dictionary list", () => {
  it("gets one at the next start, enabled, behind the others and as listed (STORE-21)", async () => {
    const first = new AppHarness();
    await settled();
    await first.importDictionaries(
      ...dictionaryNamed("one", "One"),
      ...dictionaryNamed("two", "Two"),
      ...dictionaryNamed("three", "Three"),
    );
    // Three imports take more turns than one wait has.
    await settled();
    const away = { id: "id of a missing dictionary", enabled: false };
    // As after a page that ended before the other two were written.
    await storeEntries(first, [away, { id: ID_2, enabled: false }]);

    const second = await nextVisit(first);

    expect(await storedEntries(second)).toEqual([
      away,
      { id: ID_2, enabled: false },
      { id: ID_1, enabled: true },
      { id: ID_3, enabled: true },
    ]);
  });

  it("is all that is written at a start, so nothing when each has one", async () => {
    const first = await visitWithCzech();

    const second = await nextVisit(first);

    expect(second.storage.writes.dictionaryList).toBe(1);
  });

  it("gets none written over a Dictionary list that cannot be read (STORE-16)", async () => {
    const first = await visitWithCzech();
    await storeEntries(first, []);
    first.storage.failReads(new Error("unreadable"));
    const writes = first.storage.writes.dictionaryList;

    const second = await nextVisit(first);

    expect(second.storage.writes.dictionaryList).toBe(writes);
    second.storage.restore();
    expect(await storedEntries(second)).toEqual([]);
  });
});
