// A video that stops working while it is open (PLAY-19, PLAY-24), through the
// app. What Retry then does is in app.retry.test.ts.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import {
  failureOf,
  PLAY_FAILED,
  withBrokenVideo,
} from "./testing/broken-video.ts";
import { playbackOf, withVideo } from "./testing/open-video.ts";

describe("while the failure is shown (PLAY-24)", () => {
  it("play.toggle does nothing", async () => {
    const harness = await withBrokenVideo();

    harness.app.commands.run({ id: "play.toggle" });

    expect(read(harness.engine.playback).paused).toBe(true);
    expect(playbackOf(harness).paused).toBe(true);
  });

  // The video is 10 s long and broke 4 s in.
  it.each([
    { call: { id: "play.seek-to", args: { ms: 7000 } }, timeMs: 7000 },
    { call: { id: "play.seek-to", args: { ms: 90_000 } }, timeMs: 10_000 },
    { call: { id: "play.seek-step", args: { ms: -5000 } }, timeMs: 0 },
    { call: { id: "play.seek-step", args: { ms: 5000 } }, timeMs: 9000 },
    { call: { id: "play.stop" }, timeMs: 0 },
  ] as const)(
    "$call.id moves to $timeMs ms without the engine",
    async ({ call, timeMs }) => {
      const harness = await withBrokenVideo();
      const broken = read(harness.engine.playback);

      harness.app.commands.run(call);

      expect(playbackOf(harness)).toMatchObject({ timeMs, paused: true });
      expect(read(harness.engine.playback)).toBe(broken);
    },
  );
});

describe("a video that broke after it had ended", () => {
  it("has not ended any more once moved back", async () => {
    const harness = await withVideo();
    harness.app.commands.run({ id: "play.toggle" });
    harness.engine.advance(10_000);
    harness.engine.fail(new Error("decode"));

    harness.app.commands.run({ id: "play.seek-to", args: { ms: 3000 } });

    expect(playbackOf(harness)).toMatchObject({ timeMs: 3000, ended: false });
  });
});

describe("an engine error during playback", () => {
  it("changes no more what the session shows, whatever the engine says", async () => {
    const harness = await withBrokenVideo();

    await harness.engine.play();
    harness.engine.advance(1000);

    expect(playbackOf(harness)).toMatchObject({ timeMs: 4000, paused: true });
  });

  it("shows the failure, and keeps the video open and paused where it was", async () => {
    const harness = await withVideo();
    expect(failureOf(harness)).toBeNull();

    harness.app.commands.run({ id: "play.toggle" });
    harness.engine.advance(4000);
    harness.engine.fail(new Error("decode"));

    expect(failureOf(harness)).toEqual(PLAY_FAILED);
    expect(playbackOf(harness)).toMatchObject({ timeMs: 4000, paused: true });
    expect(harness.playbackSession?.fileName).toBe("Episode 1.mp4");
    expect(harness.engine.closed).toBe(false);
  });

  it("pauses an engine that still claims to play", async () => {
    const harness = await withVideo();
    harness.app.commands.run({ id: "play.toggle" });

    harness.engine.fail(new Error("decode"), { paused: false });

    expect(playbackOf(harness).paused).toBe(true);
    expect(read(harness.engine.playback).paused).toBe(true);
  });

  it("is logged once with its cause, without a Notice", async () => {
    const harness = await withVideo();
    const cause = new Error("decode");

    harness.engine.fail(cause);
    harness.engine.fail(new Error("again"));

    expect(harness.logger.entries).toEqual([
      { ...PLAY_FAILED, level: "error", cause },
    ]);
    expect(harness.notices).toEqual([]);
  });
});
