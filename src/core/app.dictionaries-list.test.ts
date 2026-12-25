// The list of the imported dictionaries and their App settings entries, through
// the app (DICT-25, STORE-2).
import { describe, expect, it } from "vitest";
import { APP_SETTINGS_KEY, type DictionaryEntry } from "./records.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { ID_1, ID_2, ID_3 } from "./testing/fake-id-generator.ts";
import { dictionaryNamed } from "./testing/picked-dictionaries.ts";

/** The entries of the dictionaries in the stored App settings. */
async function storedEntries({ storage }: AppHarness): Promise<unknown> {
  const { appSettings, close } = await storage.open();
  const record = await appSettings.find(APP_SETTINGS_KEY);
  close();
  return record?.content.dictionaries;
}

/**
 * A first visit that has imported the dictionary "Czech" under the first id; the
 * App settings record has the second one.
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

/** Makes these the only entries of dictionaries in the stored App settings. */
async function storeEntries(
  { storage }: AppHarness,
  dictionaries: readonly DictionaryEntry[],
): Promise<void> {
  const { appSettings, close } = await storage.open();
  const record = await appSettings.find(APP_SETTINGS_KEY);
  if (!record) throw new Error("There are no App settings yet.");
  await appSettings.put({
    ...record,
    content: { ...record.content, dictionaries },
  });
  close();
}

describe("the list of dictionaries", () => {
  it("has the imported dictionaries at a later visit", async () => {
    const second = await nextVisit(await visitWithCzech());

    expect(second.dictionaries).toEqual([
      { id: ID_1, name: "Czech", state: "imported" },
    ]);
  });

  it("starts in the order of the App settings, with a dictionary unknown there last", async () => {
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
      { id: ID_3, name: "Three", state: "imported" },
      { id: ID_2, name: "Two", state: "imported" },
      { id: ID_1, name: "One", state: "imported" },
    ]);
  });
});

describe("the App settings entry of a dictionary", () => {
  it("is added at the end, enabled, once its import has succeeded (STORE-2)", async () => {
    const harness = new AppHarness();
    await settled();
    await harness.importDictionaries(...dictionaryNamed("cs-en", "Czech"));
    expect(await storedEntries(harness)).toEqual([{ id: ID_1, enabled: true }]);
    expect(harness.storage.writes.appSettings).toBe(1);
  });

  it("goes behind the others, of which one without its dictionary stays (STORE-19)", async () => {
    const first = await visitWithCzech();
    const away = { id: "id of a missing dictionary", enabled: false };
    await storeEntries(first, [away, { id: ID_1, enabled: false }]);
    const second = await nextVisit(first);

    await second.importDictionaries(...dictionaryNamed("en-cs", "English"));

    // The App settings record has taken the second id.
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
    const imported = { id: ID_3, name: "English", state: "imported" };
    expect(second.dictionaries).toEqual([imported]);

    letGo();
    await settled();

    expect(second.dictionaries).toEqual([
      { id: ID_1, name: "Czech", state: "imported" },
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
      { id: ID_1, name: "Czech", state: "imported" },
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
      { id: ID_1, name: "Czech", state: "imported" },
    ]);
  });
});

describe("a stored dictionary without an entry in the App settings", () => {
  it("gets one at the next start, enabled, behind the others and as listed (STORE-2)", async () => {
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

    expect(second.storage.writes.appSettings).toBe(1);
  });

  it("gets none written over App settings that cannot be read (STORE-16)", async () => {
    const first = await visitWithCzech();
    await storeEntries(first, []);
    first.storage.failReads(new Error("unreadable"));
    const writes = first.storage.writes.appSettings;

    const second = await nextVisit(first);

    expect(second.storage.writes.appSettings).toBe(writes);
    second.storage.restore();
    expect(await storedEntries(second)).toEqual([]);
  });
});
