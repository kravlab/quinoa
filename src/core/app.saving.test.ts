// What happens when the app cannot save (STORE-15, STORE-16), through the app.
import { describe, expect, it, vi } from "vitest";
import { StorageFullError } from "./app-storage.ts";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakeAppStorage } from "./testing/fake-app-storage.ts";

/** The Notice of STORE-16. */
const NOTHING_SAVED = { code: "store.settings-not-saved", params: {} };

/** The Notice of STORE-15, for any reason but a full storage. */
const NOT_SAVED = {
  code: "store.state-not-saved",
  params: { reason: "other" },
};

const cause = new Error("broken");

/** Chooses a volume, which is written at once, and waits for the write. */
async function changeVolume(
  { app }: AppHarness,
  volume: number,
): Promise<void> {
  app.commands.run({ id: "play.set-volume", args: { volume } });
  await settled();
}

/** Has only the Dictionary list of `storage` fail to be read. */
function failDictionaryList(storage: FakeAppStorage): void {
  const open = storage.open.bind(storage);
  vi.spyOn(storage, "open").mockImplementation(async (events) => {
    const repositories = await open(events);
    const { dictionaryList } = repositories;
    /** Fails the read with `cause`. */
    const find = () => Promise.reject(cause);
    return { ...repositories, dictionaryList: { ...dictionaryList, find } };
  });
}

/** The app once its storage is open. */
async function started(): Promise<AppHarness> {
  const harness = new AppHarness();
  await settled();
  return harness;
}

describe("a write that fails", () => {
  it("gives one Notice for a series and is always logged (ERR-9)", async () => {
    const harness = await started();
    harness.storage.failWrites(cause);

    await changeVolume(harness, 0.4);
    await changeVolume(harness, 0.5);

    expect(harness.notices).toEqual([NOT_SAVED]);
    const failure = { ...NOT_SAVED, level: "error", cause };
    expect(harness.logger.entries).toEqual([failure, failure]);
  });

  it("is told as a full storage when there is no room (STORE-15)", async () => {
    const harness = await started();
    const full = new StorageFullError();
    harness.storage.failWrites(full);

    await changeVolume(harness, 0.4);

    const notice = {
      code: "store.state-not-saved",
      params: { reason: "storage-full" },
    };
    expect(harness.notices).toEqual([notice]);
    expect(harness.logger.entries).toEqual([
      { ...notice, level: "error", cause: full },
    ]);
  });
});

describe("a write that succeeds after a failure", () => {
  it("closes the Notice, and the next failure gives one again", async () => {
    const harness = await started();
    harness.storage.failWrites(cause);
    await changeVolume(harness, 0.4);

    harness.storage.restore();
    await changeVolume(harness, 0.5);
    expect(harness.notices).toEqual([]);

    harness.storage.failWrites(cause);
    await changeVolume(harness, 0.6);
    expect(harness.notices).toEqual([NOT_SAVED]);
  });

  // As for a command and an unexpected error (ERR-21): the success of a write
  // begun before the failure says nothing about it.
  it("ends no series when it began before the failure", async () => {
    const harness = await started();
    const letGo = harness.storage.holdWrites();
    await changeVolume(harness, 0.4);
    harness.storage.failWrites(cause);
    await changeVolume(harness, 0.5);

    letGo();
    await settled();
    expect(harness.notices).toEqual([NOT_SAVED]);

    for (const { id } of read(harness.app.notices.visible)) {
      harness.app.notices.close(id);
    }
    await changeVolume(harness, 0.6);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toHaveLength(2);
  });
});

describe("a storage that cannot be used", () => {
  it.each([
    {
      name: "does not open",
      fail: (storage: FakeAppStorage) => storage.failOpen(cause),
    },
    {
      name: "does not give the App settings",
      fail: (storage: FakeAppStorage) => storage.failReads(cause),
    },
    { name: "does not give the Dictionary list", fail: failDictionaryList },
  ])(
    "is told once when it $name, and gets no write (STORE-16)",
    async ({ fail }) => {
      const storage = new FakeAppStorage();
      fail(storage);
      const harness = new AppHarness({ storage });
      await settled();
      // It would work now, but what is stored is unknown to this run.
      storage.restore();

      await changeVolume(harness, 0.4);
      await harness.open("Episode 1.mp4");

      expect(harness.notices).toEqual([NOTHING_SAVED]);
      expect(harness.logger.entries).toEqual([
        { ...NOTHING_SAVED, level: "error", cause },
      ]);
      expect(storage.writes).toEqual({
        appSettings: 0,
        videoStates: 0,
        dictionaryList: 0,
      });
      expect(read(harness.app.player.sound).volume).toBe(0.4);
      expect(harness.engine.volume).toBe(0.4);
    },
  );

  // An open connection holds back an upgrade of the database by another tab.
  it("keeps no connection that is of no use", async () => {
    const storage = new FakeAppStorage();
    storage.failReads(cause);

    new AppHarness({ storage });
    await settled();

    expect(storage.connections).toBe(0);
  });
});
