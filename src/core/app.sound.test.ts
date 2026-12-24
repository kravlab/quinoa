// The volume and mute of the app and how they reach the engines, through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import type { Sound } from "./sound.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { withVideo } from "./testing/open-video.ts";

/** What the app reports about the sound now. */
function soundOf({ app }: AppHarness): Sound {
  return read(app.player.sound);
}

describe("the sound of the app", () => {
  it("starts at volume 1 with mute off (PLAY-21)", () => {
    expect(soundOf(new AppHarness())).toEqual({ volume: 1, muted: false });
  });
});

describe("play.set-volume", () => {
  it("changes the volume of the open video at once", async () => {
    const harness = await withVideo();

    harness.app.commands.run({
      id: "play.set-volume",
      args: { volume: 0.4 },
    });

    expect(soundOf(harness)).toEqual({ volume: 0.4, muted: false });
    expect(harness.engine).toMatchObject({ volume: 0.4, muted: false });
  });
});

describe("a video opened later", () => {
  it("is played with the sound set before (PLAY-26)", async () => {
    const harness = new AppHarness();
    harness.app.commands.run({
      id: "play.set-volume",
      args: { volume: 0.4 },
    });

    await harness.open("Episode 1.mp4");

    expect(harness.engine.volume).toBe(0.4);
    expect(soundOf(harness)).toEqual({ volume: 0.4, muted: false });
  });
});

describe("a video that was loading while the sound changed", () => {
  it("is played with the sound as it is now (PLAY-26)", async () => {
    const harness = await withVideo();
    harness.nextOpen("pending");
    await harness.open("Episode 2.mp4");

    harness.app.commands.run({
      id: "play.set-volume",
      args: { volume: 0.2 },
    });
    harness.engine.settleOpen({ durationMs: 10_000 });
    await settled();

    expect(harness.playbackSession?.fileName).toBe("Episode 2.mp4");
    expect(harness.engine.volume).toBe(0.2);
  });
});

describe("a video that another one replaced", () => {
  it("has an engine that the sound reaches no more", async () => {
    const harness = await withVideo();
    const replaced = harness.engine;
    await harness.open("Episode 2.mp4");

    harness.app.commands.run({
      id: "play.set-volume",
      args: { volume: 0.2 },
    });
    harness.app.commands.run({ id: "play.toggle-mute" });

    expect(replaced).toMatchObject({ volume: 1, muted: false });
  });
});

describe("play.toggle-mute", () => {
  it("turns the sound off and on again, keeping the volume", async () => {
    const harness = await withVideo();
    harness.app.commands.run({
      id: "play.set-volume",
      args: { volume: 0.4 },
    });

    harness.app.commands.run({ id: "play.toggle-mute" });
    expect(soundOf(harness)).toEqual({ volume: 0.4, muted: true });
    expect(harness.engine).toMatchObject({ volume: 0.4, muted: true });

    harness.app.commands.run({ id: "play.toggle-mute" });
    expect(soundOf(harness)).toEqual({ volume: 0.4, muted: false });
    expect(harness.engine).toMatchObject({ volume: 0.4, muted: false });
  });

  it("holds for a video opened while the sound is off (PLAY-26)", async () => {
    const harness = await withVideo();
    harness.app.commands.run({ id: "play.toggle-mute" });

    await harness.open("Episode 2.mp4");

    expect(harness.engine.muted).toBe(true);
    expect(soundOf(harness)).toEqual({ volume: 1, muted: true });
  });
});

describe("play.volume-step", () => {
  // PLAY-23: steps of 0.05, up unmutes.
  it.each([
    { delta: -0.05, muted: false, expected: { volume: 0.45, muted: false } },
    { delta: -0.05, muted: true, expected: { volume: 0.45, muted: true } },
    { delta: 0.05, muted: true, expected: { volume: 0.55, muted: false } },
  ])(
    "steps 0.5 by $delta while muted is $muted",
    async ({ delta, muted, expected }) => {
      const harness = await withVideo();
      harness.app.commands.run({
        id: "play.set-volume",
        args: { volume: 0.5 },
      });
      if (muted) harness.app.commands.run({ id: "play.toggle-mute" });

      harness.app.commands.run({ id: "play.volume-step", args: { delta } });

      expect(soundOf(harness)).toEqual(expected);
      expect(harness.engine).toMatchObject(expected);
    },
  );

  it("changes the sound also while no video is open", () => {
    const harness = new AppHarness();

    harness.app.commands.run({
      id: "play.volume-step",
      args: { delta: -0.05 },
    });

    expect(soundOf(harness)).toEqual({ volume: 0.95, muted: false });
    expect(harness.logger.entries).toEqual([]);
  });
});
