// How a time of the subtitle file becomes a time of the video (SUB-24, SUB-29, SUB-30).
import { describe, expect, it } from "vitest";
import { DEFAULT_TIMING, toVideoTime } from "./timing.ts";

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
