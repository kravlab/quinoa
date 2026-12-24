// The speeds of PLAY-4 and how the speed keys move between them (PLAY-22).
import { describe, expect, it } from "vitest";
import { SPEEDS, stepSpeed } from "./speed.ts";

describe("SPEEDS", () => {
  it("are the seven values of PLAY-4, slowest first", () => {
    expect(SPEEDS).toEqual([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
  });
});

describe("stepSpeed", () => {
  it.each([
    { from: 1, steps: 1, to: 1.25 },
    { from: 1, steps: -1, to: 0.75 },
    { from: 0.75, steps: 3, to: 1.5 },
  ] as const)(
    "moves $steps places from $from to $to",
    ({ from, steps, to }) => {
      expect(stepSpeed(from, steps)).toBe(to);
    },
  );

  // PLAY-22: no wrapping around.
  it.each([
    { from: 2, steps: 1, to: 2 },
    { from: 0.5, steps: -1, to: 0.5 },
    { from: 1.5, steps: 5, to: 2 },
    { from: 0.75, steps: -5, to: 0.5 },
  ] as const)(
    "stops at $to when $steps places from $from pass it",
    ({ from, steps, to }) => {
      expect(stepSpeed(from, steps)).toBe(to);
    },
  );
});
