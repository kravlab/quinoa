// The AppStorage of platform in the IndexedDB of Chrome. Every test has a
// database of its own, which is deleted afterwards (QA-17).
import { describe, expect, it, onTestFinished, vi } from "vitest";
import {
  SETTINGS_RECORD,
  dictionaryListRecord,
  videoRecord,
  videoTombstone,
} from "../core/app-storage-harness.contract.ts";
import { describeAppStorageContract } from "../core/app-storage.contract.ts";
import { StorageFullError } from "../core/app-storage.ts";
import { APP_SETTINGS_KEY, DICTIONARY_LIST_KEY } from "../core/records.ts";
import type { Migration } from "../core/schema.ts";
import { createIndexedDbStorage } from "./indexed-db-storage.ts";
import {
  contentOf,
  databaseName,
  deleteDatabase,
} from "./testing/databases.ts";

describeAppStorageContract("createIndexedDbStorage", () => {
  const name = databaseName();
  return Promise.resolve({
    storage: createIndexedDbStorage({ name }),
    newer: createIndexedDbStorage({ name, migrations: [MUTE] }),
    dispose: () => deleteDatabase(name),
  });
});

/** A new database with a connection to it; both go when the test ends. */
async function openNew() {
  const name = databaseName();
  onTestFinished(() => deleteDatabase(name));
  const repositories = await createIndexedDbStorage({ name }).open();
  onTestFinished(() => repositories.close());
  return { name, ...repositories };
}

it("commits an update as soon as it is written, as the page may be left (STORE-10)", async () => {
  const { dictionaryList } = await openNew();
  const commit = vi.spyOn(IDBTransaction.prototype, "commit");
  onTestFinished(() => commit.mockRestore());
  await dictionaryList.update(DICTIONARY_LIST_KEY, () =>
    dictionaryListRecord(),
  );

  expect(commit).toHaveBeenCalledOnce();
});

// The log is an inner matter, but no other test would see it grow forever.
describe("createIndexedDbStorage, in its change log", () => {
  it("keeps one line for each key after several writes", async () => {
    const { name, videoStates } = await openNew();

    await videoStates.put(videoRecord("v1:a"));
    await videoStates.put(videoRecord("v1:b"));
    await videoStates.put(videoRecord("v1:a"));
    await videoStates.put(videoRecord("v1:a"));

    expect(await contentOf(name, "video-states-log")).toEqual([
      { key: "v1:b", revision: 2 },
      { key: "v1:a", revision: 4 },
    ]);
  });

  it("keeps no line for a key whose record was moved to another", async () => {
    const { name, videoStates } = await openNew();
    await videoStates.put(videoRecord("v1:a"));

    await videoStates.rekey("v1:a", videoRecord("v2:a"));

    expect(await contentOf(name, "video-states-log")).toEqual([
      { key: "v2:a", revision: 2 },
    ]);
  });

  it("keeps one line for a key that was updated", async () => {
    const { name, dictionaryList } = await openNew();
    await dictionaryList.put(dictionaryListRecord());

    await dictionaryList.update(DICTIONARY_LIST_KEY, () =>
      dictionaryListRecord(),
    );

    expect(await contentOf(name, "dictionary-list-log")).toEqual([
      { key: DICTIONARY_LIST_KEY, revision: 2 },
    ]);
  });

  it("gives writes of two connections at the same time their own revisions", async () => {
    const { name, videoStates } = await openNew();
    const other = await createIndexedDbStorage({ name }).open();
    onTestFinished(() => other.close());

    await Promise.all([
      videoStates.put(videoRecord("v1:a")),
      other.videoStates.put(videoRecord("v1:b")),
    ]);

    expect(await contentOf(name, "video-states-log")).toEqual([
      { key: expect.stringMatching(/^v1:[ab]$/), revision: 1 },
      { key: expect.stringMatching(/^v1:[ab]$/), revision: 2 },
    ]);
    expect(await videoStates.find("v1:a")).toEqual(videoRecord("v1:a"));
    expect(await videoStates.find("v1:b")).toEqual(videoRecord("v1:b"));
  });

  it("keeps one line for each key after external changes", async () => {
    const { name, videoStates } = await openNew();
    await videoStates.put(videoRecord("v1:a", { modifiedAt: 1000 }));

    await videoStates.applyExternal([
      videoRecord("v1:a", { modifiedAt: 2000 }),
      videoRecord("v1:b"),
    ]);

    expect(await contentOf(name, "video-states-log")).toEqual([
      { key: "v1:a", revision: 2 },
      { key: "v1:b", revision: 3 },
    ]);
  });
});

/** Makes the browser refuse the write of the record with this key. */
function refuseWriteOf(key: string, cause: unknown): void {
  const put = IDBObjectStore.prototype.put;
  const spy = vi
    .spyOn(IDBObjectStore.prototype, "put")
    .mockImplementation(function (this: IDBObjectStore, row) {
      if (row.record.key === key) throw cause;
      return put.call(this, row);
    });
  onTestFinished(() => spy.mockRestore());
}

// No test can fill the storage or break the disk, so the failure is put in.
describe("createIndexedDbStorage, when a write fails", () => {
  it("rejects with the reason and takes over none of the external records", async () => {
    const { videoStates } = await openNew();
    const cause = new Error("broken");
    refuseWriteOf("v1:b", cause);

    const applied = videoStates.applyExternal([
      videoRecord("v1:a"),
      videoRecord("v1:b"),
    ]);

    await expect(applied).rejects.toBe(cause);
    expect((await videoStates.changesAfter(null)).records).toEqual([]);
  });

  it("keeps a record at its old key when it cannot be moved", async () => {
    const { videoStates } = await openNew();
    await videoStates.put(videoRecord("v1:a"));
    const cause = new Error("broken");
    refuseWriteOf("v2:a", cause);

    const moved = videoStates.rekey("v1:a", videoRecord("v2:a"));

    await expect(moved).rejects.toBe(cause);
    expect(await videoStates.find("v1:a")).toEqual(videoRecord("v1:a"));
  });

  it("undoes a move that fails only after it was requested, and tells why", async () => {
    const { videoStates } = await openNew();
    await videoStates.put(videoRecord("v1:a"));
    await videoStates.put(videoRecord("v2:a", { modifiedAt: 7 }));
    // Unlike `put`, `add` fails on a key that is taken, and not at the call.
    const spy = vi
      .spyOn(IDBObjectStore.prototype, "put")
      .mockImplementation(function (this: IDBObjectStore, row) {
        return this.add(row);
      });
    onTestFinished(() => spy.mockRestore());

    const moved = videoStates.rekey("v1:a", videoRecord("v2:a"));

    await expect(moved).rejects.toHaveProperty("name", "ConstraintError");
    expect((await videoStates.changesAfter(null)).records).toEqual([
      videoRecord("v1:a"),
      videoRecord("v2:a", { modifiedAt: 7 }),
    ]);
  });

  it("keeps the record that an update cannot replace, and tells why", async () => {
    const { dictionaryList } = await openNew();
    await dictionaryList.put(dictionaryListRecord());
    const cause = new DOMException("full", "QuotaExceededError");
    refuseWriteOf(DICTIONARY_LIST_KEY, cause);

    const error = await dictionaryList
      .update(DICTIONARY_LIST_KEY, () =>
        dictionaryListRecord({ modifiedAt: 7 }),
      )
      .catch((e) => e);

    expect(error).toBeInstanceOf(StorageFullError);
    expect(error.cause).toBe(cause);
    expect(await dictionaryList.find(DICTIONARY_LIST_KEY)).toEqual(
      dictionaryListRecord(),
    );
  });

  it("rejects with a StorageFullError when there is no room (STORE-15)", async () => {
    const { videoStates } = await openNew();
    const cause = new DOMException("full", "QuotaExceededError");
    refuseWriteOf("v1:a", cause);

    const error = await videoStates.put(videoRecord("v1:a")).catch((e) => e);

    expect(error).toBeInstanceOf(StorageFullError);
    expect(error.cause).toBe(cause);
  });
});

/** A made-up migration to version 2, of the App settings only. */
const MUTE: Migration = {
  appSettings: (content) => ({ ...Object(content), muted: false }),
  videoStates: (content) => content,
  dictionaryList: (content) => content,
};

/** A new database at version 1 with a record of each kind and a tombstone. */
async function writeAtVersion1(): Promise<string> {
  const name = databaseName();
  onTestFinished(() => deleteDatabase(name));
  const { appSettings, videoStates, dictionaryList, close } =
    await createIndexedDbStorage({ name }).open();
  await appSettings.put(SETTINGS_RECORD);
  await dictionaryList.put(dictionaryListRecord());
  await videoStates.put(videoRecord("v1:a"));
  await videoStates.applyExternal([videoTombstone("v1:b", 1000)]);
  close();
  return name;
}

describe("createIndexedDbStorage, when the schema is newer than the data", () => {
  it("migrates every record, and the change cursors stay valid", async () => {
    const name = await writeAtVersion1();

    const storage = createIndexedDbStorage({ name, migrations: [MUTE] });
    const { appSettings, videoStates, dictionaryList, close } =
      await storage.open();
    onTestFinished(close);

    expect(await appSettings.find(APP_SETTINGS_KEY)).toEqual({
      ...SETTINGS_RECORD,
      schemaVersion: 2,
      content: { ...SETTINGS_RECORD.content, muted: false },
    });
    expect(await dictionaryList.find(DICTIONARY_LIST_KEY)).toEqual(
      dictionaryListRecord({ schemaVersion: 2 }),
    );
    expect(await videoStates.changesAfter(null)).toEqual({
      records: [
        { ...videoRecord("v1:a"), schemaVersion: 2 },
        { ...videoTombstone("v1:b", 1000), schemaVersion: 2 },
      ],
      cursor: { revision: 2 },
    });
  });

  it("does not open when a migration fails, and keeps the data as they were", async () => {
    const name = await writeAtVersion1();
    const cause = new Error("cannot migrate");
    const failing: Migration = {
      ...MUTE,
      videoStates() {
        throw cause;
      },
    };

    const opening = createIndexedDbStorage({
      name,
      migrations: [failing],
    }).open();

    await expect(opening).rejects.toBe(cause);
    const { appSettings, videoStates, close } = await createIndexedDbStorage({
      name,
    }).open();
    onTestFinished(close);
    expect(await appSettings.find(APP_SETTINGS_KEY)).toEqual(SETTINGS_RECORD);
    expect(await videoStates.find("v1:a")).toEqual(videoRecord("v1:a"));
  });
});

// The contract has the rest of it.
it("tells the VersionError of the browser as the cause for newer data", async () => {
  const name = await writeAtVersion1();
  const newer = await createIndexedDbStorage({
    name,
    migrations: [MUTE],
  }).open();
  newer.close();

  const opening = createIndexedDbStorage({ name }).open();

  await expect(opening).rejects.toHaveProperty("cause.name", "VersionError");
});
