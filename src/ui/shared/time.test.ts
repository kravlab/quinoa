// How the time slider writes times (PLAY-1).
import { describe, expect, it } from "vitest";

import { formatOffset, formatTime } from "./time.ts";

describe("formatTime", () => {
  it.each([
    [0, "0:00"],
    [5_000, "0:05"],
    [83_000, "1:23"],
    [3_599_000, "59:59"],
    [3_600_000, "1:00:00"],
    [36_065_000, "10:01:05"],
  ])("writes %i ms as %s", (ms, text) => {
    expect(formatTime(ms)).toBe(text);
  });

  it("counts only the seconds that have passed completely", () => {
    expect(formatTime(59_999.9)).toBe("0:59");
  });

  it("has a text for a time that is not known", () => {
    expect(formatTime(null)).toBe("--:--");
  });
});

describe("formatOffset", () => {
  it.each([
    [1_300, "+1.3 s"],
    [-200, "-0.2 s"],
    [0, "+0.0 s"],
    [-0, "+0.0 s"],
    [100_000, "+100.0 s"],
    [-61_000, "-61.0 s"],
  ])("writes %i ms as %s (SUB-31)", (ms, text) => {
    expect(formatOffset(ms)).toBe(text);
  });

  it("writes no sign of minus for what rounds to zero", () => {
    expect(formatOffset(-40)).toBe("+0.0 s");
  });
});
