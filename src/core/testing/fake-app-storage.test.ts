import { describe, expect, it } from "vitest";
import {
  SETTINGS_RECORD,
  dictionaryListRecord,
  videoRecord,
} from "../app-storage-harness.contract.ts";
import { describeAppStorageContract } from "../app-storage.contract.ts";
import { APP_SETTINGS_KEY } from "../records.ts";
import { FakeAppStorage } from "./fake-app-storage.ts";

describeAppStorageContract("FakeAppStorage", () => {
  const storage = new FakeAppStorage();
  const newer = new FakeAppStorage({ newerThan: storage });
  return Promise.resolve({ storage, newer, dispose() {} });
});

describe("FakeAppStorage", () => {
  const cause = new Error("broken");

  it("does not open once told to fail, until restored", async () => {
    const storage = new FakeAppStorage();
    storage.failOpen(cause);

    await expect(storage.open()).rejects.toBe(cause);

    storage.restore();
    await expect(storage.open()).resolves.toBeDefined();
  });

  it("fails every read once told to, and no write, until restored", async () => {
    const storage = new FakeAppStorage();
    const { appSettings, videoStates } = await storage.open();
    storage.failReads(cause);

    await appSettings.put(SETTINGS_RECORD);
    await expect(appSettings.find(APP_SETTINGS_KEY)).rejects.toBe(cause);
    await expect(videoStates.changesAfter(null)).rejects.toBe(cause);
    // It reads what it changes.
    await expect(
      appSettings.update(APP_SETTINGS_KEY, () => SETTINGS_RECORD),
    ).rejects.toBe(cause);

    storage.restore();
    expect(await appSettings.find(APP_SETTINGS_KEY)).toEqual(SETTINGS_RECORD);
  });

  it("fails every write once told to, and changes nothing, until restored", async () => {
    const storage = new FakeAppStorage();
    const { videoStates } = await storage.open();
    const old = videoRecord("v1:a");
    const next = videoRecord("v1:a", { modifiedAt: 9000 });
    await videoStates.put(old);
    storage.failWrites(cause);

    await expect(videoStates.put(next)).rejects.toBe(cause);
    await expect(videoStates.rekey("v1:a", next)).rejects.toBe(cause);
    await expect(videoStates.applyExternal([next])).rejects.toBe(cause);
    await expect(videoStates.update("v1:a", () => next)).rejects.toBe(cause);
    expect(await videoStates.find("v1:a")).toEqual(old);

    storage.restore();
    await videoStates.put(next);
    expect(await videoStates.find("v1:a")).toEqual(next);
  });

  it("holds an opening back until it is let go", async () => {
    const storage = new FakeAppStorage();
    const letGo = storage.holdOpen();
    let opened = false;

    const opening = storage.open().then(() => {
      opened = true;
    });
    // Far more turns than an opening that is not held takes.
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
    expect(opened).toBe(false);

    letGo();
    await opening;
    expect(opened).toBe(true);
  });

  it("holds the end of a write back until it is let go, not a failure", async () => {
    const storage = new FakeAppStorage();
    const { appSettings } = await storage.open();
    const letGo = storage.holdWrites();
    let written = false;

    const writing = appSettings.put(SETTINGS_RECORD).then(() => {
      written = true;
    });
    storage.failWrites(cause);
    await expect(appSettings.put(SETTINGS_RECORD)).rejects.toBe(cause);
    // Far more turns than a write that is not held takes.
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
    expect(written).toBe(false);

    letGo();
    await writing;
    expect(written).toBe(true);
  });

  it("holds a read back until it is let go, with what was there at the call", async () => {
    const storage = new FakeAppStorage();
    const { videoStates } = await storage.open();
    const letGo = storage.holdReads();
    let found: unknown;

    const reading = videoStates.find("v1:a").then((record) => {
      found = record;
    });
    await videoStates.put(videoRecord("v1:a"));
    // Far more turns than a read that is not held takes.
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
    expect(found).toBeUndefined();

    letGo();
    await reading;
    expect(found).toBeNull();
  });

  it("counts the connections that are open, each closed once", async () => {
    const storage = new FakeAppStorage();
    const first = await storage.open();
    await storage.open();
    expect(storage.connections).toBe(2);

    first.close();
    first.close();

    expect(storage.connections).toBe(1);
  });

  it("counts the writes to each repository, also those that fail", async () => {
    const storage = new FakeAppStorage();
    const { appSettings, videoStates, dictionaryList } = await storage.open();
    expect(storage.writes).toEqual({
      appSettings: 0,
      videoStates: 0,
      dictionaryList: 0,
    });

    await appSettings.put(SETTINGS_RECORD);
    await dictionaryList.put(dictionaryListRecord());
    await videoStates.put(videoRecord("v1:a"));
    storage.failWrites(cause);
    await expect(videoStates.put(videoRecord("v1:a"))).rejects.toBe(cause);

    await expect(
      videoStates.update("v1:a", () => videoRecord("v1:a")),
    ).rejects.toBe(cause);

    expect(storage.writes).toEqual({
      appSettings: 1,
      videoStates: 3,
      dictionaryList: 1,
    });
  });
});
