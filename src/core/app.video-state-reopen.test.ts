// Videos opened again, on a later visit or while they are still open (OPEN-6,
// OPEN-10, STORE-12), through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { failureOf } from "./testing/broken-video.ts";
import { FakeAppStorage } from "./testing/fake-app-storage.ts";
import { FakePickedFile } from "./testing/fake-picked-file.ts";
import {
  playbackOf,
  playbackSessionOf,
  withVideo,
} from "./testing/open-video.ts";
import { srtFile } from "./testing/srt-file.ts";
import { nextVisit, storedOf } from "./testing/stored-video.ts";
import { namedFile } from "./testing/video-file.ts";

/** The app with a video at 4 s that has a track and a speed of its own. */
async function withWatched(): Promise<AppHarness> {
  const harness = await withVideo();
  await harness.pickFile(1, srtFile("one.srt"));
  harness.app.commands.run({ id: "play.set-speed", args: { speed: 1.5 } });
  harness.app.commands.run({ id: "play.toggle" });
  harness.engine.advance(4000);
  await settled();
  return harness;
}

describe("a video opened while it is open already", () => {
  it("goes on as the open one is, not as it was last stored", async () => {
    const harness = await withWatched();
    const before = await storedOf(harness, "Episode 1.mp4");
    expect(before?.content.positionMs).toBe(0);

    await harness.open("Episode 1.mp4");

    expect(harness.engines).toHaveLength(2);
    expect(playbackOf(harness)).toMatchObject({ timeMs: 4000, paused: true });
    expect(read(playbackSessionOf(harness).speed)).toBe(1.5);
    expect(harness.track(1).fileName).toBe("one.srt");
    const after = await storedOf(harness, "Episode 1.mp4");
    expect(after?.id).toBe(before?.id);
    expect(after?.content.positionMs).toBe(4000);
  });

  // The seek is made at the earliest moment there is.
  it("is written last by the new session, however early that is", async () => {
    const harness = await withWatched();
    const { app, playbackSession: current } = harness;
    app.player.playbackSession.subscribe((session) => {
      if (session === current) return;
      app.commands.run({ id: "play.seek-to", args: { ms: 9000 } });
    });

    await harness.open("Episode 1.mp4");

    const stored = await storedOf(harness, "Episode 1.mp4");
    expect(stored?.content.positionMs).toBe(9000);
  });

  it("takes over what was done while it was opening", async () => {
    const harness = await withWatched();
    harness.nextOpen("pending");
    await harness.open("Episode 1.mp4");

    harness.app.commands.run({ id: "play.seek-to", args: { ms: 8000 } });
    harness.engine.settleOpen({ durationMs: 10_000 });
    await settled();

    expect(harness.engines).toHaveLength(2);
    expect(playbackOf(harness).timeMs).toBe(8000);
  });

  it("goes on as it is also when nothing is saved (STORE-16)", async () => {
    const storage = new FakeAppStorage();
    storage.failOpen(new Error("broken"));
    const harness = new AppHarness({ storage });
    await harness.open("Episode 1.mp4");
    harness.app.commands.run({ id: "play.seek-to", args: { ms: 4000 } });

    await harness.open("Episode 1.mp4");

    expect(playbackOf(harness).timeMs).toBe(4000);
  });
});

describe("a video opened again later", () => {
  it("has all it was closed with on the next visit", async () => {
    const first = await withWatched();
    first.app.pageHidden();
    await settled();

    const second = await nextVisit(first);
    await second.open("Episode 1.mp4");

    expect(playbackOf(second)).toMatchObject({ timeMs: 4000, paused: true });
    expect(read(playbackSessionOf(second).speed)).toBe(1.5);
    expect(second.track(1).fileName).toBe("one.srt");
  });

  it("is known by its bytes under any name (SEAM-8)", async () => {
    const harness = await withWatched();
    const { size } = namedFile("Episode 1.mp4");
    const bytes = await namedFile("Episode 1.mp4").read(0, size);
    await harness.open("Episode 2.mp4");

    await harness.open(new FakePickedFile("renamed.mkv", bytes));

    expect(harness.playbackSession?.fileName).toBe("renamed.mkv");
    expect(playbackOf(harness).timeMs).toBe(4000);
  });

  it("shares nothing with another video", async () => {
    const harness = await withWatched();
    await harness.open("Episode 2.mp4");
    expect(playbackOf(harness).timeMs).toBe(0);
    expect(read(playbackSessionOf(harness).speed)).toBe(1);
    expect(harness.track1).toBeNull();
    harness.app.commands.run({ id: "play.seek-to", args: { ms: 6000 } });

    await harness.open("Episode 1.mp4");
    expect(playbackOf(harness).timeMs).toBe(4000);
    await harness.open("Episode 2.mp4");
    expect(playbackOf(harness).timeMs).toBe(6000);
  });

  it("begins at the start after it was watched to the end (STORE-6)", async () => {
    const harness = await withWatched();
    harness.engine.advance(6000);
    expect(playbackOf(harness).ended).toBe(true);

    await harness.open("Episode 2.mp4");
    await harness.open("Episode 1.mp4");

    expect(playbackOf(harness).timeMs).toBe(0);
    expect(read(playbackSessionOf(harness).speed)).toBe(1.5);
  });

  it("begins at the start after it was moved to its end (STORE-6)", async () => {
    const harness = await withWatched();

    harness.app.commands.run({ id: "play.seek-to", args: { ms: 10_000 } });
    await settled();

    // Written at the seek, so that a tab that is killed now has it.
    const stored = await storedOf(harness, "Episode 1.mp4");
    expect(stored?.content.positionMs).toBe(0);
  });

  it("begins at the start after its engine broke at the end and was retried", async () => {
    const harness = await withWatched();
    harness.engine.advance(6000);
    harness.engine.fail(new Error("decode"));
    harness.app.commands.run({ id: "play.retry" });
    await settled();
    expect(failureOf(harness)).toBeNull();

    harness.app.pageHidden();
    await settled();

    const stored = await storedOf(harness, "Episode 1.mp4");
    expect(stored?.content.positionMs).toBe(0);
  });
});
