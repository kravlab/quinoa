// What the app does when tabs of two versions of it share the storage (BUILD-14 to
// BUILD-16).
import { describe, expect, it } from "vitest";
import { NewerDataError, type Repositories } from "./app-storage.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakeAppStorage } from "./testing/fake-app-storage.ts";
import { FakeAppUpdates } from "./testing/fake-app-updates.ts";
import { FakeReloadMemory } from "./testing/fake-reload-memory.ts";
import { withVideo } from "./testing/open-video.ts";
import { recordOf } from "./testing/stored-video.ts";

/** The app with a video 4 s in, whose position is not stored yet. */
async function withPlaying(): Promise<AppHarness> {
  const harness = await withVideo();
  harness.app.commands.run({ id: "play.toggle" });
  harness.engine.advance(4000);
  return harness;
}

/** A tab with the next version of the app, which wants the storage of `harness`. */
function openNewer({ storage }: AppHarness) {
  const tab: { opened: Repositories | null } = { opened: null };
  void new FakeAppStorage({ newerThan: storage })
    .open()
    .then((repositories) => (tab.opened = repositories));
  return tab;
}

/** A storage that the next version of the app has opened before. */
async function newerStorage(): Promise<FakeAppStorage> {
  const storage = new FakeAppStorage();
  (await new FakeAppStorage({ newerThan: storage }).open()).close();
  return storage;
}

/** The app in a tab that `reloadMemory` is of, once it has tried the storage. */
async function load(
  storage: FakeAppStorage,
  reloadMemory: FakeReloadMemory,
): Promise<AppHarness> {
  const harness = new AppHarness({ storage, reloadMemory });
  await settled();
  return harness;
}

/** The Notice of STORE-16. */
const NOTHING_SAVED = { code: "store.settings-not-saved", params: {} };

describe("data of a newer version (BUILD-15)", () => {
  it("reload the page without a Notice, with an entry in the log (ERR-17)", async () => {
    const harness = await load(await newerStorage(), new FakeReloadMemory());

    expect(harness.reloads).toBe(1);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([
      { ...NOTHING_SAVED, level: "error", cause: expect.any(NewerDataError) },
    ]);
  });

  it("are told once a reload has not helped, and the player works without saving (STORE-16)", async () => {
    const storage = await newerStorage();
    const reloadMemory = new FakeReloadMemory();
    await load(storage, reloadMemory);

    const second = await load(storage, reloadMemory);
    await second.open("Episode 1.mp4");

    expect(second.reloads).toBe(0);
    expect(second.notices).toEqual([NOTHING_SAVED]);
    expect(second.playbackSession?.fileName).toBe("Episode 1.mp4");
  });

  it("change nothing in a tab that is leaving, which has not reloaded for them", async () => {
    const storage = await newerStorage();
    const reloadMemory = new FakeReloadMemory();
    const letGo = storage.holdOpen();
    const harness = await load(storage, reloadMemory);

    harness.app.commands.run({ id: "app.reload" });
    letGo();
    await settled();

    expect(harness.reloads).toBe(1);
    expect(harness.notices).toEqual([]);
    expect((await load(storage, reloadMemory)).reloads).toBe(1);
  });

  it("are told at once by a tab that could not remember the reload", async () => {
    const reloadMemory = new FakeReloadMemory();
    reloadMemory.makeUnusable();

    const harness = await load(await newerStorage(), reloadMemory);

    expect(harness.reloads).toBe(0);
    expect(harness.notices).toEqual([NOTHING_SAVED]);
  });
});

describe("a start after a reload for data of a newer version (BUILD-15)", () => {
  /**
   * How often the tab reloads when it meets newer data again, after it reloaded
   * for them once and then started on `storage` as `start` does.
   */
  async function reloadsAfter(
    storage: FakeAppStorage,
    start: (harness: AppHarness) => void,
  ): Promise<number> {
    const newer = await newerStorage();
    const reloadMemory = new FakeReloadMemory();
    await load(newer, reloadMemory);
    start(await load(storage, reloadMemory));
    await settled();
    return (await load(newer, reloadMemory)).reloads;
  }

  it("allows a reload again when the storage is open and the UI is shown", async () => {
    const reloads = await reloadsAfter(new FakeAppStorage(), ({ app }) =>
      app.uiStarted(),
    );

    expect(reloads).toBe(1);
  });

  it("allows none when the UI is not shown", async () => {
    expect(await reloadsAfter(new FakeAppStorage(), () => {})).toBe(0);
  });

  it("allows none when the storage does not open", async () => {
    const broken = new FakeAppStorage();
    broken.failOpen(new Error("broken"));

    const reloads = await reloadsAfter(broken, ({ app }) => app.uiStarted());

    expect(reloads).toBe(0);
  });
});

describe("a newer version that wants the storage (BUILD-14)", () => {
  it("gets it once the position is written, and the page reloads", async () => {
    const harness = await withPlaying();
    const letGo = harness.storage.holdWrites();

    const newer = openNewer(harness);
    await settled();
    expect(newer.opened).toBeNull();
    expect(harness.reloads).toBe(0);

    letGo();
    await settled();
    expect(harness.reloads).toBe(1);
    const { key } = recordOf("Episode 1.mp4");
    const stored = await newer.opened?.videoStates.find(key);
    expect(stored?.content.positionMs).toBe(4000);
  });

  it("waits 1 s at most for a write that does not end", async () => {
    const harness = await withPlaying();
    harness.storage.holdWrites();
    const newer = openNewer(harness);
    await settled();

    harness.clock.advance(999);
    await settled();
    expect(harness.reloads).toBe(0);
    expect(newer.opened).toBeNull();

    harness.clock.advance(1);
    await settled();
    expect(harness.reloads).toBe(1);
    expect(newer.opened).not.toBeNull();
  });

  it("is let in at once by a tab without a video", async () => {
    const harness = new AppHarness();
    await settled();

    const newer = openNewer(harness);
    await settled();

    expect(harness.reloads).toBe(1);
    expect(newer.opened).not.toBeNull();
  });

  it("starts no second save and no second reload in a tab that is leaving", async () => {
    const harness = await withPlaying();
    const letGo = harness.storage.holdWrites();
    harness.app.commands.run({ id: "app.reload" });
    await settled();

    openNewer(harness);
    harness.app.commands.run({ id: "app.reload" });
    await settled();
    letGo();
    await settled();

    expect(harness.storage.writes.videoStates).toBe(1);
    expect(harness.reloads).toBe(1);
  });

  it("gets it at once from a tab that is leaving and still waits for a takeover", async () => {
    const appUpdates = new FakeAppUpdates();
    appUpdates.install();
    const harness = new AppHarness({ appUpdates });
    await settled();
    appUpdates.install();
    appUpdates.holdTakeovers();
    harness.app.commands.run({ id: "app.reload" });
    await settled();

    const newer = openNewer(harness);
    await settled();

    expect(newer.opened).not.toBeNull();
    expect(harness.reloads).toBe(0);
  });

  it("gets it from a tab that is leaving once the write under way has ended", async () => {
    const harness = await withPlaying();
    harness.appUpdates.install();
    harness.appUpdates.install();
    harness.appUpdates.holdTakeovers();
    const letGo = harness.storage.holdWrites();
    harness.app.commands.run({ id: "app.reload" });
    await settled();

    const newer = openNewer(harness);
    await settled();
    expect(newer.opened).toBeNull();

    letGo();
    await settled();
    const { key } = recordOf("Episode 1.mp4");
    const stored = await newer.opened?.videoStates.find(key);
    expect(stored?.content.positionMs).toBe(4000);
    expect(harness.reloads).toBe(0);
  });

  it("waits 1 s at most for that write, also in a tab that is leaving", async () => {
    const harness = await withPlaying();
    harness.appUpdates.install();
    harness.appUpdates.install();
    harness.appUpdates.holdTakeovers();
    harness.storage.holdWrites();
    harness.app.commands.run({ id: "app.reload" });
    await settled();
    const newer = openNewer(harness);
    await settled();

    harness.clock.advance(999);
    await settled();
    expect(newer.opened).toBeNull();

    harness.clock.advance(1);
    await settled();
    expect(newer.opened).not.toBeNull();
    expect(harness.reloads).toBe(0);
  });

  // The page still lives for a moment, and it is told that it is being left.
  it("leaves a tab that writes nothing more and reports nothing", async () => {
    const harness = await withPlaying();
    openNewer(harness);
    await settled();
    const { videoStates } = harness.storage.writes;

    harness.app.pageHidden();
    harness.app.commands.run({ id: "play.set-volume", args: { volume: 0.4 } });
    await settled();

    expect(harness.storage.writes).toEqual({
      appSettings: 0,
      videoStates,
      dictionaryList: 0,
    });
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([]);
  });
});
