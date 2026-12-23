// The open Playback session and the commands that change it, through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import type { Playback } from "./player-engine.ts";
import { AppHarness } from "./testing/app-harness.ts";

/** The app with a video of this length open, 10 s unless it matters. */
async function withVideo(durationMs: number | null = 10_000) {
  const harness = new AppHarness();
  harness.nextOpen({ durationMs });
  await harness.open("Episode 1.mp4");
  return harness;
}

/** What the open Playback session reports now. */
function playbackOf({ playbackSession }: AppHarness): Playback {
  if (!playbackSession) throw new Error("No Playback session is open.");
  return read(playbackSession.playback);
}

describe("the Playback session", () => {
  it("shows its picture in the container the UI gives", async () => {
    const harness = await withVideo();
    const container = {};

    harness.playbackSession?.showIn(container);

    expect(harness.engine.container).toBe(container);
  });
});

describe("without a Playback session", () => {
  it.each([
    { id: "play.toggle" },
    { id: "play.seek-to", args: { ms: 1000 } },
  ] as const)("$id does nothing", (call) => {
    const harness = new AppHarness();

    harness.app.commands.run(call);

    expect(harness.playbackSession).toBeNull();
    expect(harness.logger.entries).toEqual([]);
  });
});

describe("play.toggle", () => {
  it("plays when paused, and pauses when playing", async () => {
    const harness = await withVideo();

    harness.app.commands.run({ id: "play.toggle" });
    expect(playbackOf(harness).paused).toBe(false);

    harness.app.commands.run({ id: "play.toggle" });
    expect(playbackOf(harness).paused).toBe(true);
  });
});

describe("play.seek-to", () => {
  it.each([
    { ms: 4000, timeMs: 4000 },
    { ms: -500, timeMs: 0 },
    { ms: 10_500, timeMs: 10_000 },
  ])("moves a 10 s video to $timeMs ms for $ms", async ({ ms, timeMs }) => {
    const harness = await withVideo(10_000);
    harness.engine.seekTo(7000);

    harness.app.commands.run({ id: "play.seek-to", args: { ms } });

    expect(playbackOf(harness).timeMs).toBe(timeMs);
  });

  it("limits only the start of a video of unknown duration", async () => {
    const harness = await withVideo(null);

    harness.app.commands.run({ id: "play.seek-to", args: { ms: 90_000 } });
    expect(playbackOf(harness).timeMs).toBe(90_000);

    harness.app.commands.run({ id: "play.seek-to", args: { ms: -1 } });
    expect(playbackOf(harness).timeMs).toBe(0);
  });
});
