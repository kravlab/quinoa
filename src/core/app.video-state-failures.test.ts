// A video whose Video state cannot be used (OPEN-12), through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakeAppStorage } from "./testing/fake-app-storage.ts";
import type { FakePickedFile } from "./testing/fake-picked-file.ts";
import { playbackOf, playbackSessionOf } from "./testing/open-video.ts";
import { srtFile } from "./testing/srt-file.ts";
import { recordOf, storedOf, visitWith } from "./testing/stored-video.ts";
import { rememberedTrack } from "./testing/tracks-harness.ts";
import { namedFile } from "./testing/video-file.ts";

/** The Notice of OPEN-12. */
const UNAVAILABLE = {
  code: "open.state-unavailable",
  params: { file: "Episode 1.mp4" },
};

const cause = new Error("broken");

/** What an earlier visit left of the video that the tests open. */
const RECORD = recordOf("Episode 1.mp4", {
  speed: 1.5,
  positionMs: 4000,
  tracks: { 1: rememberedTrack(), 2: null },
});

/** What can fail in the lookup, once the storage is open. */
const FAILURES: readonly {
  readonly what: string;
  readonly fail: (harness: AppHarness, file: FakePickedFile) => void;
}[] = [
  {
    what: "the file cannot be read",
    fail: (_, file) => file.makeUnreadable(cause),
  },
  {
    what: "the digest fails",
    fail: ({ hasher }) => hasher.failWith(cause),
  },
  {
    what: "the stored state cannot be read",
    fail: ({ storage }) => storage.failReads(cause),
  },
];

/** An app with a stored video, whose lookup is about to `fail`. */
async function withFailure({ fail }: (typeof FAILURES)[number]) {
  const harness = await visitWith(RECORD);
  const file = namedFile("Episode 1.mp4");
  fail(harness, file);
  return { harness, file };
}

describe.each(FAILURES)("when $what (OPEN-12)", (failure) => {
  it("the video opens as a new one, with a warning", async () => {
    const { harness, file } = await withFailure(failure);

    await harness.open(file);

    const session = playbackSessionOf(harness);
    expect(playbackOf(harness)).toMatchObject({ timeMs: 0, paused: true });
    expect(read(session.speed)).toBe(1);
    expect(harness.track1).toBeNull();
    expect(harness.notices).toEqual([UNAVAILABLE]);
    expect(harness.logger.entries).toEqual([
      { ...UNAVAILABLE, level: "warning", cause },
    ]);
  });

  it("nothing is written in that session", async () => {
    const { harness, file } = await withFailure(failure);
    const { storage, app } = harness;
    const before = storage.writes.videoStates;
    await harness.open(file);
    // The storage would take a write again.
    storage.restore();

    await harness.pickFile(2, srtFile("two.srt"));
    app.commands.run({ id: "play.set-speed", args: { speed: 2 } });
    app.commands.run({ id: "play.toggle" });
    harness.engine.advance(6000);
    harness.clock.advance(6000);
    app.commands.run({ id: "play.seek-to", args: { ms: 9000 } });
    app.pageHidden();
    app.commands.run({ id: "app.reload" });
    await settled();
    harness.nextOpen({ durationMs: 5000 });
    await harness.open("Episode 2.mp4");

    expect(harness.reloads).toBe(1);
    expect(storage.writes.videoStates).toBe(before);
    expect(await storedOf(harness, "Episode 1.mp4")).toEqual(RECORD);
  });
});

describe("a video opened again after its Video state could not be read", () => {
  it("is looked up anew, also while it is open", async () => {
    const harness = await visitWith(RECORD);
    harness.storage.failReads(cause);
    await harness.open("Episode 1.mp4");
    harness.storage.restore();

    await harness.open("Episode 1.mp4");

    expect(playbackOf(harness).timeMs).toBe(4000);
    expect(harness.notices).toEqual([]);
  });
});

/** The app after a video has opened with the warning. */
async function withWarning(): Promise<AppHarness> {
  const harness = await visitWith(RECORD);
  const file = namedFile("Episode 1.mp4");
  file.makeUnreadable(cause);
  await harness.open(file);
  return harness;
}

describe("the warning about an unusable Video state", () => {
  it("goes when another video opens (ERR-6)", async () => {
    const harness = await withWarning();

    await harness.open("Episode 2.mp4");

    expect(harness.notices).toEqual([]);
  });

  it("is given once the app has read its settings, not before", async () => {
    const storage = new FakeAppStorage();
    const first = new AppHarness({ storage });
    await first.open("Episode 2.mp4");
    await first.pickFile(1, srtFile("one.srt"));
    first.app.commands.run({
      id: "sub.set-font-size",
      args: { track: 1, percent: 7 },
    });
    await settled();
    const letGo = storage.holdOpen();
    const harness = new AppHarness({ storage });
    const file = namedFile("Episode 1.mp4");
    file.makeUnreadable(cause);

    await harness.open(file);
    expect(harness.playbackSession).toBeNull();

    letGo();
    await settled();
    await harness.pickFile(1, srtFile("one.srt"));
    expect(harness.notices).toEqual([UNAVAILABLE]);
    expect(read(harness.track(1).fontSizePercent)).toBe(7);
  });

  it("is given also when nothing is saved at all (ERR-17)", async () => {
    const storage = new FakeAppStorage();
    storage.failOpen(new Error("no storage"));
    const harness = new AppHarness({ storage });
    const file = namedFile("Episode 1.mp4");
    file.makeUnreadable(cause);

    await harness.open(file);

    expect(harness.playbackSession?.fileName).toBe("Episode 1.mp4");
    expect(harness.notices).toEqual([
      UNAVAILABLE,
      { code: "store.settings-not-saved", params: {} },
    ]);
    expect(harness.logger.entries).toContainEqual({
      ...UNAVAILABLE,
      level: "warning",
      cause,
    });
  });
});
