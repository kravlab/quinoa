// How the volume and mute of the app change (PLAY-21, PLAY-23, PLAY-26).
import { describe, expect, it } from "vitest";
import { DEFAULT_SOUND, setVolume, stepVolume } from "./sound.ts";

describe("DEFAULT_SOUND", () => {
  it("is volume 1 with mute off (PLAY-21)", () => {
    expect(DEFAULT_SOUND).toEqual({ volume: 1, muted: false });
  });
});

describe("stepVolume", () => {
  // 0.52 + 0.05 is 0.57, whose nearest step of 0.05 is 0.55.
  it.each([
    { from: 0.5, delta: 0.05, to: 0.55 },
    { from: 0.5, delta: -0.05, to: 0.45 },
    { from: 0.52, delta: 0.05, to: 0.55 },
    { from: 0.1, delta: 0.05, to: 0.15 },
    { from: 0.3, delta: -0.05, to: 0.25 },
  ])(
    "gives $to for $delta from $from, rounded to the step (PLAY-23)",
    ({ from, delta, to }) => {
      const sound = { volume: from, muted: false };

      expect(stepVolume(sound, delta)).toEqual({ volume: to, muted: false });
    },
  );

  it.each([
    { from: 1, delta: 0.05, to: 1 },
    { from: 0, delta: -0.05, to: 0 },
  ])("stays at $to when $delta would pass it", ({ from, delta, to }) => {
    const sound = { volume: from, muted: false };

    expect(stepVolume(sound, delta)).toEqual({ volume: to, muted: false });
  });

  it.each([
    { from: 0.5, to: 0.55 },
    { from: 1, to: 1 },
  ])("unmutes on a step up from $from (PLAY-23)", ({ from, to }) => {
    const sound = { volume: from, muted: true };

    expect(stepVolume(sound, 0.05)).toEqual({ volume: to, muted: false });
  });

  it("lowers a muted volume and leaves it muted", () => {
    const sound = { volume: 0.5, muted: true };

    expect(stepVolume(sound, -0.05)).toEqual({ volume: 0.45, muted: true });
  });
});

describe("setVolume", () => {
  it.each([
    { volume: 0.33, to: 0.33 },
    { volume: 0, to: 0 },
    { volume: 1.5, to: 1 },
    { volume: -0.5, to: 0 },
  ])("gives $to for $volume, unmuted (PLAY-26)", ({ volume, to }) => {
    expect(setVolume(volume)).toEqual({ volume: to, muted: false });
  });
});
