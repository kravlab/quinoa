// Asking the browser to keep the storage for good, through the app (STORE-17,
// STORE-18).
import { describe, expect, it, vi } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakeDictionaryStore } from "./testing/fake-dictionary-store.ts";
import { FakeStorageQuota } from "./testing/fake-storage-quota.ts";
import {
  dictionaryFiles,
  dictionaryNamed,
} from "./testing/picked-dictionaries.ts";

const ID_1 = "00000000-0000-4000-8000-000000000001";
const ID_2 = "00000000-0000-4000-8000-000000000002";

/** Whether the app says that the browser may delete what is stored. */
const isNotPersisted = ({ app }: AppHarness) =>
  read(app.dictionaries.storageNotPersisted);

describe("the request for persistent storage at start", () => {
  it("is made at every start, also once it was granted (STORE-17)", async () => {
    const { storageQuota } = new AppHarness();
    await settled();
    expect(storageQuota.persistRequests).toBe(1);

    const second = new AppHarness({ storageQuota });
    await settled();

    expect(storageQuota.persistRequests).toBe(2);
    expect(second.logger.entries).toEqual([]);
  });

  it("is only logged and shown in place when it is refused (STORE-18, ERR-17)", async () => {
    const storageQuota = new FakeStorageQuota();
    storageQuota.refusePersist();
    const letGo = storageQuota.holdPersist();
    const harness = new AppHarness({ storageQuota });
    await settled();
    // Nothing is known yet.
    expect(isNotPersisted(harness)).toBe(false);

    letGo();
    await settled();

    expect(isNotPersisted(harness)).toBe(true);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([
      { code: "store.not-persisted", level: "warning", params: {} },
    ]);
  });

  it("stops nothing when the browser fails to answer (ERR-14)", async () => {
    const storageQuota = new FakeStorageQuota();
    const cause = new Error("no answer");
    storageQuota.failPersist(cause);

    const harness = new AppHarness({ storageQuota });
    await settled();

    expect(isNotPersisted(harness)).toBe(false);
    const report = { code: "app.unexpected-error", params: {} };
    expect(harness.notices).toEqual([report]);
    expect(harness.logger.entries).toEqual([
      { ...report, level: "error", cause },
    ]);
  });
});

/** The files of a dictionary whose import fails as damaged. */
const damaged = (base: string) =>
  dictionaryFiles(base, { ifo: { wordcount: "2" } });

/** The app after a start at which the browser refused. */
async function refusedAtStart(): Promise<AppHarness> {
  const storageQuota = new FakeStorageQuota();
  storageQuota.refusePersist();
  const harness = new AppHarness({ storageQuota });
  await settled();
  return harness;
}

describe("the request for persistent storage before an import", () => {
  it("is answered before the import begins, which goes on after a refusal with a Notice (STORE-18)", async () => {
    const harness = await refusedAtStart();
    const letGo = harness.storageQuota.holdPersist();
    const imports = vi.spyOn(harness.dictionaryStore, "import");

    await harness.importDictionaries(...dictionaryNamed("one", "One"));
    expect(harness.storageQuota.persistRequests).toBe(2);
    expect(imports).not.toHaveBeenCalled();
    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "one", state: "importing", progress: 0 },
    ]);

    letGo();
    await settled();
    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "One", state: "imported" },
    ]);
    const report = { code: "store.not-persisted", params: {} };
    expect(harness.notices).toEqual([report]);
    expect(harness.logger.entries).toEqual([
      { ...report, level: "warning" },
      { ...report, level: "warning" },
    ]);
    expect(isNotPersisted(harness)).toBe(true);
  });

  it("ends the warning and its Notice when it is granted at last (STORE-18, ERR-6)", async () => {
    const harness = await refusedAtStart();
    await harness.importDictionaries(...damaged("one"));
    expect(harness.notices).toMatchObject([
      { code: "dict.import-failed" },
      { code: "store.not-persisted" },
    ]);
    harness.storageQuota.grantPersist();

    await harness.importDictionaries(...dictionaryNamed("two", "Two"));

    expect(isNotPersisted(harness)).toBe(false);
    expect(harness.notices).toMatchObject([{ code: "dict.import-failed" }]);
  });

  it("is not made when it was granted at start", async () => {
    const harness = new AppHarness();
    await settled();

    await harness.importDictionaries(...dictionaryNamed("one", "One"));

    expect(harness.storageQuota.persistRequests).toBe(1);
  });

  it("is not made for a pick with incomplete dictionaries only", async () => {
    const harness = await refusedAtStart();

    await harness.importDictionaries(...dictionaryNamed("one", "One").slice(1));

    expect(harness.dictionaries).toMatchObject([{ state: "failed" }]);
    expect(harness.storageQuota.persistRequests).toBe(1);
    expect(harness.notices).toMatchObject([{ code: "dict.import-failed" }]);
  });

  it("is not made when an earlier visit has imported a dictionary, also before the App settings are read (STORE-17)", async () => {
    const first = await refusedAtStart();
    await first.importDictionaries(...dictionaryNamed("one", "One"));
    first.storage.holdOpen();
    const { storage, dictionaryStore, storageQuota, idGenerator } = first;
    const second = new AppHarness({
      storage,
      dictionaryStore,
      storageQuota,
      idGenerator,
    });
    await settled();
    expect(second.dictionaries).toEqual([]);
    expect(storageQuota.persistRequests).toBe(3);

    await second.importDictionaries(...dictionaryNamed("two", "Two"));

    expect(second.dictionaries).toMatchObject([
      { name: "Two", state: "imported" },
    ]);
    expect(storageQuota.persistRequests).toBe(3);
    expect(second.notices).toEqual([]);
  });

  it("is made for each pick until one has imported a dictionary (STORE-17)", async () => {
    const harness = await refusedAtStart();

    await harness.importDictionaries(...damaged("one"));
    expect(harness.storageQuota.persistRequests).toBe(2);
    await harness.importDictionaries(...dictionaryNamed("two", "Two"));
    expect(harness.storageQuota.persistRequests).toBe(3);
    await harness.importDictionaries(...dictionaryNamed("three", "Three"));

    expect(harness.storageQuota.persistRequests).toBe(3);
  });

  it("is not made for a pick that was cancelled before its turn (DICT-7)", async () => {
    const harness = await refusedAtStart();
    const letGo = harness.dictionaryStore.holdImports(0.5);
    await harness.importDictionaries(...damaged("one"));
    await harness.importDictionaries(...dictionaryNamed("two", "Two"));
    harness.app.commands.run({
      id: "dict.cancel-import",
      args: { dictionary: ID_2 },
    });

    letGo();
    await settled();

    // The first ended without an import, so another pick would ask again.
    expect(harness.dictionaries).toMatchObject([{ id: ID_1, state: "failed" }]);
    expect(harness.storageQuota.persistRequests).toBe(2);
  });

  it("is not made when the store does not open (STORE-19)", async () => {
    const storageQuota = new FakeStorageQuota();
    storageQuota.refusePersist();
    const dictionaryStore = new FakeDictionaryStore();
    let failOpening!: () => void;
    vi.spyOn(dictionaryStore, "open").mockReturnValue(
      new Promise((_, reject) => {
        failOpening = () => reject(new Error("in use"));
      }),
    );
    const harness = new AppHarness({ storageQuota, dictionaryStore });
    await harness.importDictionaries(...dictionaryNamed("one", "One"));
    expect(harness.dictionaries).toMatchObject([{ state: "importing" }]);

    failOpening();
    await settled();

    expect(storageQuota.persistRequests).toBe(1);
    expect(harness.notices).toEqual([]);
  });

  it("is made once for a pick, also when its first dictionary fails", async () => {
    const harness = await refusedAtStart();

    await harness.importDictionaries(
      ...damaged("one"),
      ...dictionaryNamed("two", "Two"),
    );

    expect(harness.dictionaries).toMatchObject([
      { name: "one", state: "failed" },
      { name: "Two", state: "imported" },
    ]);
    expect(harness.storageQuota.persistRequests).toBe(2);
  });

  it("lets an import be cancelled before the answer, and the next one goes on (DICT-7)", async () => {
    const harness = await refusedAtStart();
    const letGo = harness.storageQuota.holdPersist();
    const imports = vi.spyOn(harness.dictionaryStore, "import");
    await harness.importDictionaries(
      ...dictionaryNamed("one", "One"),
      ...dictionaryNamed("two", "Two"),
    );
    harness.app.commands.run({
      id: "dict.cancel-import",
      args: { dictionary: ID_1 },
    });

    letGo();
    await settled();

    expect(harness.dictionaries).toEqual([
      { id: ID_2, name: "Two", state: "imported" },
    ]);
    expect(imports.mock.calls.map(([job]) => job.id)).toEqual([ID_2]);
  });

  it("does not stop the import when the browser fails to answer (ERR-14)", async () => {
    const harness = await refusedAtStart();
    const cause = new Error("no answer");
    harness.storageQuota.failPersist(cause);

    await harness.importDictionaries(...dictionaryNamed("one", "One"));

    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "One", state: "imported" },
    ]);
    const report = { code: "app.unexpected-error", params: {} };
    expect(harness.notices).toEqual([report]);
    expect(harness.logger.entries.slice(1)).toEqual([
      { ...report, level: "error", cause },
    ]);
    // The refusal at start is still the last answer.
    expect(isNotPersisted(harness)).toBe(true);
  });

  it("is not undone by a refusal at start that comes later", async () => {
    const storageQuota = new FakeStorageQuota();
    let refuse!: () => void;
    vi.spyOn(storageQuota, "persist").mockReturnValueOnce(
      new Promise((resolve) => {
        refuse = () => resolve(false);
      }),
    );
    const harness = new AppHarness({ storageQuota });
    await harness.importDictionaries(...dictionaryNamed("one", "One"));

    refuse();
    await settled();

    expect(isNotPersisted(harness)).toBe(false);
    expect(harness.logger.entries).toEqual([]);
  });
});
