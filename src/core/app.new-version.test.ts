// A new version of the app that is installed and waits (BUILD-12, BUILD-13), through
// the app.
import { describe, expect, it, vi } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakeAppStorage } from "./testing/fake-app-storage.ts";
import { FakeAppUpdates } from "./testing/fake-app-updates.ts";
import { FakeReloadMemory } from "./testing/fake-reload-memory.ts";
import { storedOf } from "./testing/stored-video.ts";

/** The Notice of BUILD-12, which says whether a video is open. */
const newVersion = (videoOpen: boolean) => ({
  code: "build.new-version",
  params: { videoOpen },
});

/** A browser that has the app already, as after an earlier visit. */
function visited(): FakeAppUpdates {
  const appUpdates = new FakeAppUpdates();
  appUpdates.install();
  return appUpdates;
}

/** The app with a video 4 s in, whose position is not stored yet. */
async function withPlaying(appUpdates: FakeAppUpdates): Promise<AppHarness> {
  const harness = new AppHarness({ appUpdates });
  await harness.open("Episode 1.mp4");
  harness.app.commands.run({ id: "play.toggle" });
  harness.engine.advance(4000);
  return harness;
}

/** Runs the command and waits until nothing goes on but what is held up. */
async function reload(harness: AppHarness): Promise<void> {
  harness.app.commands.run({ id: "app.reload" });
  await settled();
}

describe("the Notice of a new version (BUILD-12)", () => {
  it("comes when the version is installed, and the log has it (ERR-17)", () => {
    const harness = new AppHarness({ appUpdates: visited() });
    expect(harness.notices).toEqual([]);

    harness.appUpdates.install();

    expect(harness.notices).toEqual([newVersion(false)]);
    expect(harness.logger.entries).toEqual([
      { ...newVersion(false), level: "warning" },
    ]);
  });

  it("says that a video is open", async () => {
    const harness = new AppHarness({ appUpdates: visited() });
    await harness.open("Episode 1.mp4");

    harness.appUpdates.install();

    expect(harness.notices).toEqual([newVersion(true)]);
  });

  it("says so from the moment on that a video opens, in its place", async () => {
    const harness = new AppHarness({ appUpdates: visited() });
    harness.appUpdates.install();
    const [before] = read(harness.app.notices.visible);

    await harness.open("Episode 1.mp4");

    expect(harness.notices).toEqual([newVersion(true)]);
    expect(read(harness.app.notices.visible)[0]?.id).toBe(before?.id);
    expect(harness.logger.entries).toHaveLength(1);
  });

  it("stays closed once the user has closed it", async () => {
    const harness = new AppHarness({ appUpdates: visited() });
    harness.appUpdates.install();
    for (const { id } of read(harness.app.notices.visible)) {
      harness.app.notices.close(id);
    }

    await harness.open("Episode 1.mp4");

    expect(harness.notices).toEqual([]);
  });

  it("comes at the start when the version was installed before", () => {
    const appUpdates = visited();
    appUpdates.install();

    const harness = new AppHarness({ appUpdates });

    expect(harness.notices).toEqual([newVersion(false)]);
  });
});

describe("a reload while a new version waits (BUILD-13)", () => {
  it("lets the version take over once the position is written, and then reloads", async () => {
    const appUpdates = visited();
    const harness = await withPlaying(appUpdates);
    appUpdates.install();
    const letWritesGo = harness.storage.holdWrites();
    const letTakeoverGo = appUpdates.holdTakeovers();

    await reload(harness);
    expect(appUpdates.asked).toBe(0);

    letWritesGo();
    await settled();
    expect(appUpdates.asked).toBe(1);
    expect(harness.reloads).toBe(0);

    letTakeoverGo();
    await settled();
    expect(harness.reloads).toBe(1);
  });

  it("waits 3 s at most for a takeover, and reloads again once that comes later", async () => {
    const harness = new AppHarness({ appUpdates: visited() });
    harness.appUpdates.install();
    const letGo = harness.appUpdates.holdTakeovers();
    await reload(harness);

    harness.clock.advance(2999);
    await settled();
    expect(harness.reloads).toBe(0);

    harness.clock.advance(1);
    await settled();
    expect(harness.reloads).toBe(1);

    // The browser may have lost the first one with the old version.
    letGo();
    await settled();
    expect(harness.reloads).toBe(2);
  });

  it("saves again before it reloads once more for a late takeover", async () => {
    const appUpdates = visited();
    const harness = await withPlaying(appUpdates);
    appUpdates.install();
    const letTakeoverGo = appUpdates.holdTakeovers();
    await reload(harness);
    harness.clock.advance(3000);
    await settled();
    // The video plays on in the page that is still there.
    harness.engine.advance(2000);
    const letWritesGo = harness.storage.holdWrites();

    letTakeoverGo();
    await settled();
    expect(harness.reloads).toBe(1);

    letWritesGo();
    await settled();
    expect(harness.reloads).toBe(2);
    const stored = await storedOf(harness, "Episode 1.mp4");
    expect(stored?.content.positionMs).toBe(6000);
  });

  it("goes on when the browser does not say whether one waits, which is logged", async () => {
    const harness = new AppHarness();
    const cause = new Error("no answer");
    harness.appUpdates.failActivate(cause);

    await reload(harness);

    expect(harness.reloads).toBe(1);
    expect(harness.clock.waiting).toBe(0);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([
      { code: "app.unexpected-error", level: "error", params: {}, cause },
    ]);
  });
});

describe("a reload for data of a newer version (BUILD-15)", () => {
  it("lets the version that waits take over", async () => {
    const storage = new FakeAppStorage();
    (await new FakeAppStorage({ newerThan: storage }).open()).close();
    const appUpdates = visited();
    appUpdates.install();

    const harness = new AppHarness({ storage, appUpdates });
    await settled();

    expect(appUpdates.asked).toBe(1);
    expect(harness.reloads).toBe(1);
  });
});

describe("an old version that starts after the takeover (BUILD-13)", () => {
  /** The next page of a tab, which finds that it is of a version already replaced. */
  async function startReplaced(reloadMemory: FakeReloadMemory) {
    const appUpdates = visited();
    appUpdates.replaceUnheard();
    const harness = new AppHarness({ appUpdates, reloadMemory });
    harness.app.uiStarted();
    await settled();
    return harness;
  }

  it("reloads, but not again when that has not helped, however often it starts", async () => {
    const reloadMemory = new FakeReloadMemory();

    expect((await startReplaced(reloadMemory)).reloads).toBe(1);
    expect((await startReplaced(reloadMemory)).reloads).toBe(0);
    expect((await startReplaced(reloadMemory)).reloads).toBe(0);
  });

  it("tells of an unexpected error when the reload has not helped", async () => {
    const reloadMemory = new FakeReloadMemory();
    const first = await startReplaced(reloadMemory);
    expect(first.logger.entries).toEqual([]);

    const second = await startReplaced(reloadMemory);

    expect(second.notices).toEqual([
      { code: "app.unexpected-error", params: {} },
    ]);
    expect(second.logger.entries).toMatchObject([
      {
        code: "app.unexpected-error",
        level: "error",
        cause: { message: "The page is still of a replaced version." },
      },
    ]);
  });

  it("reloads also when the tab has done so for newer data already", async () => {
    const reloadMemory = new FakeReloadMemory();
    reloadMemory.note("newer-data");

    expect((await startReplaced(reloadMemory)).reloads).toBe(1);
  });

  it("is not taken for replaced when the browser does not say, which is logged once", async () => {
    const appUpdates = visited();
    const cause = new Error("no answer");
    appUpdates.failStartedReplaced(cause);

    const harness = new AppHarness({ appUpdates });
    await settled();

    expect(harness.reloads).toBe(0);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([
      { code: "app.unexpected-error", level: "error", params: {}, cause },
    ]);
  });

  it("forgets the earlier reloads when the browser does not say, and logs that once", async () => {
    const appUpdates = visited();
    appUpdates.failStartedReplaced(new Error("no answer"));
    const reloadMemory = new FakeReloadMemory();
    reloadMemory.note("newer-data");
    const harness = new AppHarness({ appUpdates, reloadMemory });

    harness.app.uiStarted();
    await settled();

    expect(reloadMemory.note("newer-data")).toBe(true);
    expect(harness.logger.entries).toHaveLength(1);
  });
});

describe("a newer version that wants the storage (BUILD-14)", () => {
  it("gets it before the version that waits has taken over", async () => {
    const appUpdates = visited();
    const harness = new AppHarness({ appUpdates });
    await settled();
    appUpdates.install();
    appUpdates.holdTakeovers();
    const opened = vi.fn();

    void new FakeAppStorage({ newerThan: harness.storage }).open().then(opened);
    await settled();

    expect(opened).toHaveBeenCalled();
    expect(harness.reloads).toBe(0);
  });
});

describe("a new version that takes over (BUILD-13)", () => {
  it("makes every tab save its position and reload once, also the one that asked for it", async () => {
    const appUpdates = visited();
    const asking = await withPlaying(appUpdates);
    const other = await withPlaying(appUpdates);
    appUpdates.install();

    await reload(asking);

    for (const { reloads, storage } of [asking, other]) {
      expect(reloads).toBe(1);
      expect(storage.writes.videoStates).toBe(1);
    }
    const stored = await storedOf(other, "Episode 1.mp4");
    expect(stored?.content.positionMs).toBe(4000);
  });
});
