// The playback speed of the open Playback session, through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import type { Speed } from "./speed.ts";
import { AppHarness } from "./testing/app-harness.ts";

/** The app with a video open. */
async function withVideo() {
  const harness = new AppHarness();
  await harness.open("Episode 1.mp4");
  return harness;
}

/** The speed of the open Playback session. */
function speedOf({ playbackSession }: AppHarness): Speed {
  if (!playbackSession) throw new Error("No Playback session is open.");
  return read(playbackSession.speed);
}

describe("play.set-speed", () => {
  it("plays the video at the chosen speed", async () => {
    const harness = await withVideo();

    harness.app.commands.run({ id: "play.set-speed", args: { speed: 1.75 } });

    expect(speedOf(harness)).toBe(1.75);
    expect(harness.engine.speed).toBe(1.75);
  });

  it("does nothing while no video is open", () => {
    const harness = new AppHarness();

    harness.app.commands.run({ id: "play.set-speed", args: { speed: 2 } });

    expect(harness.playbackSession).toBeNull();
    expect(harness.logger.entries).toEqual([]);
  });
});

describe("the speed of a newly opened video", () => {
  it("is 1, whatever the previous video had (PLAY-20)", async () => {
    const harness = await withVideo();
    harness.app.commands.run({ id: "play.set-speed", args: { speed: 2 } });

    await harness.open("Episode 2.mp4");

    expect(speedOf(harness)).toBe(1);
    expect(harness.engine.speed).toBe(1);
  });
});

describe("play.speed-step", () => {
  // PLAY-22: no wrapping around.
  it.each([
    { from: 1, steps: 1, to: 1.25 },
    { from: 1, steps: -1, to: 0.75 },
    { from: 2, steps: 1, to: 2 },
    { from: 0.5, steps: -1, to: 0.5 },
  ] as const)(
    "goes from $from to $to for $steps step",
    async ({ from, steps, to }) => {
      const harness = await withVideo();
      harness.app.commands.run({
        id: "play.set-speed",
        args: { speed: from },
      });

      harness.app.commands.run({ id: "play.speed-step", args: { steps } });

      expect(speedOf(harness)).toBe(to);
      expect(harness.engine.speed).toBe(to);
    },
  );

  it("does nothing while no video is open", () => {
    const harness = new AppHarness();

    harness.app.commands.run({ id: "play.speed-step", args: { steps: 1 } });

    expect(harness.playbackSession).toBeNull();
    expect(harness.logger.entries).toEqual([]);
  });
});
