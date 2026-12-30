// Retry of a video that stopped working (PLAY-19, PLAY-24), through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import {
  failureOf,
  PLAY_FAILED,
  withBrokenVideo,
} from "./testing/broken-video.ts";
import {
  playbackOf,
  playbackSessionOf,
  withVideo,
} from "./testing/open-video.ts";

/** Runs Retry and waits until nothing goes on but what the test holds up. */
async function retry(harness: AppHarness): Promise<void> {
  harness.app.commands.run({ id: "play.retry" });
  await settled();
}

describe("play.retry without a broken video", () => {
  it("does nothing without a Playback session", async () => {
    const harness = new AppHarness();

    await retry(harness);

    expect(harness.engines).toEqual([]);
    expect(harness.logger.entries).toEqual([]);
  });

  it("does nothing while the video works", async () => {
    const harness = await withVideo();

    await retry(harness);

    expect(harness.engines).toHaveLength(1);
    expect(harness.engine.closed).toBe(false);
  });
});

describe("play.retry", () => {
  it("reopens the same file in the same session, paused where it was", async () => {
    const harness = await withBrokenVideo();
    const session = playbackSessionOf(harness);
    const broken = harness.engine;
    const sessions: unknown[] = [];
    harness.app.player.playbackSession.subscribe((s) => sessions.push(s));

    await retry(harness);

    expect(harness.engine).not.toBe(broken);
    expect(harness.engine.file).toBe(broken.file);
    expect(broken.closed).toBe(true);
    expect(harness.engine.closed).toBe(false);
    expect(sessions).toEqual([session]);
    expect(playbackOf(harness)).toEqual({
      timeMs: 4000,
      durationMs: 10_000,
      paused: true,
      ended: false,
      error: null,
      pictureSize: { width: 1920, height: 1080 },
    });
    expect(failureOf(harness)).toBeNull();
    // The new engine is the one the commands drive now.
    harness.app.commands.run({ id: "play.toggle" });
    harness.engine.advance(1000);
    expect(playbackOf(harness)).toMatchObject({ timeMs: 5000, paused: false });
  });

  it("shows the picture where the UI had it last", async () => {
    const harness = await withBrokenVideo();
    const container = {};
    playbackSessionOf(harness).showIn({});
    playbackSessionOf(harness).showIn(container);

    await retry(harness);

    expect(harness.engine.container).toBe(container);
  });

  it("reports no other position on its way to the kept one", async () => {
    const harness = await withBrokenVideo();
    const times: number[] = [];
    playbackSessionOf(harness).playback.subscribe(({ timeMs }) =>
      times.push(timeMs),
    );

    await retry(harness);

    expect(new Set(times)).toEqual(new Set([4000]));
  });

  it("reopens at the position of a seek made while it was loading", async () => {
    const harness = await withBrokenVideo();
    harness.nextOpen("pending");
    await retry(harness);
    expect(failureOf(harness)).toEqual(PLAY_FAILED);

    harness.app.commands.run({ id: "play.seek-to", args: { ms: 8000 } });
    harness.engine.settleOpen({ durationMs: 10_000 });
    await settled();

    expect(failureOf(harness)).toBeNull();
    expect(playbackOf(harness)).toMatchObject({ timeMs: 8000, paused: true });
    expect(read(harness.engine.playback).timeMs).toBe(8000);
  });

  it("keeps the speed, volume and mute, also those set while failed", async () => {
    const harness = await withBrokenVideo();
    const { run } = harness.app.commands;
    run({ id: "play.set-speed", args: { speed: 1.5 } });
    run({ id: "play.set-volume", args: { volume: 0.25 } });
    run({ id: "play.toggle-mute" });

    await retry(harness);

    expect(harness.engine).toMatchObject({
      speed: 1.5,
      volume: 0.25,
      muted: true,
    });
    expect(read(playbackSessionOf(harness).speed)).toBe(1.5);
  });
});

describe("play.retry that cannot reopen the file", () => {
  it("leaves the failure and the position, and logs it with the cause", async () => {
    const harness = await withBrokenVideo();
    harness.nextOpen({ reason: "unreadable" });

    await retry(harness);

    expect(failureOf(harness)).toEqual(PLAY_FAILED);
    expect(playbackOf(harness)).toMatchObject({ timeMs: 4000, paused: true });
    expect(harness.engine.closed).toBe(true);
    expect(harness.logger.entries).toMatchObject([
      { ...PLAY_FAILED, cause: { message: "decode" } },
      { ...PLAY_FAILED, level: "error", cause: { name: "VideoOpenError" } },
    ]);
    expect(harness.notices).toEqual([]);
  });

  it("leaves the failure and calls a bug an unexpected error", async () => {
    const harness = await withBrokenVideo();
    const cause = new TypeError("a bug");
    harness.nextOpen({ rejectsWith: cause });

    await retry(harness);

    expect(harness.notices).toEqual([
      { code: "app.unexpected-error", params: {} },
    ]);
    expect(harness.logger.entries.at(-1)).toMatchObject({ cause });
    expect(failureOf(harness)).toEqual(PLAY_FAILED);
    expect(harness.engine.closed).toBe(true);
  });
});

describe("the failure after a Retry or another video", () => {
  it("is gone once another video has opened", async () => {
    const harness = await withBrokenVideo();

    await harness.open("Episode 2.mp4");

    expect(failureOf(harness)).toBeNull();
    expect(playbackOf(harness).error).toBeNull();
  });

  it("is reported and shown again when the new engine fails too", async () => {
    const harness = await withBrokenVideo();
    await retry(harness);
    const cause = new Error("decode again");

    harness.engine.fail(cause);

    expect(failureOf(harness)).toEqual(PLAY_FAILED);
    expect(harness.logger.entries).toHaveLength(2);
    expect(harness.logger.entries[1]).toMatchObject({ ...PLAY_FAILED, cause });
  });
});

describe("an engine that is closed or replaced", () => {
  it("is not listened to after a Retry", async () => {
    const harness = await withBrokenVideo();
    const replaced = harness.engine;
    await retry(harness);

    replaced.seekTo(9000);

    expect(playbackOf(harness).timeMs).toBe(4000);
    expect(failureOf(harness)).toBeNull();
  });

  it("is not listened to after another video has opened", async () => {
    const harness = await withVideo();
    const replaced = harness.engine;
    await harness.open("Episode 2.mp4");

    replaced.fail(new Error("late"));

    expect(failureOf(harness)).toBeNull();
    expect(harness.logger.entries).toEqual([]);
  });
});

describe("play.retry that is given up (ARCH-23)", () => {
  it("gives way to a newer Retry", async () => {
    const harness = await withBrokenVideo();
    harness.nextOpen("pending");
    await retry(harness);
    const first = harness.engine;

    await retry(harness);

    expect(first.closed).toBe(true);
    expect(harness.engine).not.toBe(first);
    expect(harness.engine.closed).toBe(false);
    expect(failureOf(harness)).toBeNull();
    // A cancellation is not an error: only the first failure is in the log.
    expect(harness.logger.entries).toHaveLength(1);
    expect(harness.notices).toEqual([]);
  });

  it("does not give up another video that is loading from a pick", async () => {
    const harness = await withBrokenVideo();
    harness.nextOpen("pending");
    await harness.open("Episode 2.mp4");
    const loading = harness.engine;

    await retry(harness);
    loading.settleOpen({ durationMs: 5000 });
    await settled();

    expect(harness.playbackSession?.fileName).toBe("Episode 2.mp4");
    expect(loading.closed).toBe(false);
  });

  it("is given up when another video has opened", async () => {
    const harness = await withBrokenVideo();
    harness.nextOpen("pending");
    await retry(harness);
    const reopening = harness.engine;

    await harness.open("Episode 2.mp4");

    expect(reopening.closed).toBe(true);
    expect(harness.playbackSession?.fileName).toBe("Episode 2.mp4");
    expect(harness.logger.entries).toHaveLength(1);
  });
});
