// How a time of the subtitle file becomes a time of the video (SUB-24, SUB-29, SUB-30).
import { describe, expect, it } from "vitest";
import { DEFAULT_TIMING } from "../testing/default-timing.ts";
import { DEFAULT_FRAME_RATES } from "./frame-rate.ts";
import { toTrackTiming, toVideoTime } from "./timing.ts";

describe("toVideoTime", () => {
  it("leaves a time as it is with the default timing (SUB-30)", () => {
    expect(toVideoTime(83_456, DEFAULT_TIMING)).toBe(83_456);
  });

  it.each([
    { offsetMs: 1300, to: 3300 },
    { offsetMs: -2500, to: -500 },
  ])("shifts 2000 by the offset $offsetMs to $to", ({ offsetMs, to }) => {
    expect(toVideoTime(2000, { frameRate: null, offsetMs })).toBe(to);
  });

  // 1000 * 25 / (24000 / 1001) is 25 025 000 / 24 000; the second case undoes it.
  it.each([
    { ms: 1000, source: 25, target: 24_000 / 1001, to: 1042.708_333 },
    { ms: 1042.708_333, source: 24_000 / 1001, target: 25, to: 1000 },
  ])(
    "corrects $ms from $source to $target frames as $to (SUB-24)",
    ({ ms, source, target, to }) => {
      const timing = { frameRate: { source, target }, offsetMs: 0 };

      expect(toVideoTime(ms, timing)).toBeCloseTo(to, 5);
    },
  );

  it("does not round the corrected time (SUB-24)", () => {
    const timing = { frameRate: { source: 24, target: 25 }, offsetMs: 0 };

    expect(toVideoTime(1001, timing)).toBe(960.96);
  });

  // 1000 * 50 / 25 is 2000; offset first would give 2200.
  it("applies the offset after the correction (SUB-29)", () => {
    const timing = { frameRate: { source: 50, target: 25 }, offsetMs: 100 };

    expect(toVideoTime(1000, timing)).toBe(2100);
  });
});

describe("toTrackTiming", () => {
  it("gives the default timing for the default corrections (SUB-30)", () => {
    expect(toTrackTiming(DEFAULT_FRAME_RATES, 0)).toEqual(DEFAULT_TIMING);
  });

  it("has the exact frames per second of both frame rates (SUB-24, SUB-28)", () => {
    const frameRates = { source: "25", target: "23.976" } as const;

    expect(toTrackTiming(frameRates, 1300)).toEqual({
      frameRate: { source: 25, target: 24_000 / 1001 },
      offsetMs: 1300,
    });
  });

  it.each([
    { source: "25", target: null },
    { source: null, target: "25" },
  ] as const)(
    "has no correction with source $source and target $target (SUB-28)",
    (frameRates) => {
      expect(toTrackTiming(frameRates, 100)).toEqual({
        frameRate: null,
        offsetMs: 100,
      });
    },
  );
});
