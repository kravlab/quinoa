// Which Cues are active at a time of the video (SUB-19, SUB-25, SUB-26, SUB-38).
import { describe, expect, it } from "vitest";
import { DEFAULT_TIMING } from "../testing/default-timing.ts";
import { createCueIndex } from "./cue-index.ts";
import type { Cue } from "./model.ts";

/** A Cue without text: only its times matter here. */
const cue = (startMs: number, endMs: number): Cue => ({
  startMs,
  endMs,
  runs: [],
});

describe("activeAt", () => {
  it.each([
    { timeMs: 999, active: false },
    { timeMs: 1000, active: true },
    { timeMs: 1999, active: true },
    { timeMs: 2000, active: false },
  ])(
    "has a Cue from 1000 to 2000 active at $timeMs: $active (SUB-25)",
    ({ timeMs, active }) => {
      const only = cue(1000, 2000);
      const index = createCueIndex([only]);

      expect(index.activeAt(timeMs, DEFAULT_TIMING)).toEqual(
        active ? [only] : [],
      );
    },
  );

  // Corrected by 50 / 25 the Cue is 2000 to 4000, shifted by 500 it is 2500 to 4500.
  it.each([
    { timeMs: 2499, active: false },
    { timeMs: 2500, active: true },
    { timeMs: 4499, active: true },
    { timeMs: 4500, active: false },
  ])(
    "looks up corrected and shifted times, active at $timeMs: $active (SUB-24)",
    ({ timeMs, active }) => {
      const only = cue(1000, 2000);
      const index = createCueIndex([only]);
      const timing = { frameRate: { source: 50, target: 25 }, offsetMs: 500 };

      expect(index.activeAt(timeMs, timing)).toEqual(active ? [only] : []);
    },
  );

  it("finds a long early Cue behind later short ones (SUB-26)", () => {
    const long = cue(1000, 9000);
    const index = createCueIndex([long, cue(2000, 3000), cue(4000, 5000)]);

    expect(index.activeAt(6000, DEFAULT_TIMING)).toEqual([long]);
  });

  it("gives overlapping Cues in model order (SUB-19)", () => {
    const first = cue(1000, 5000);
    const second = cue(2000, 4000);
    const third = cue(3000, 6000);
    const index = createCueIndex([first, second, third]);

    expect(index.activeAt(3500, DEFAULT_TIMING)).toEqual([
      first,
      second,
      third,
    ]);
  });

  it.each([
    { timeMs: 1999, expected: "the first" },
    { timeMs: 2000, expected: "the second" },
  ])(
    "has only $expected of two Cues that touch active at $timeMs",
    ({ timeMs }) => {
      const first = cue(1000, 2000);
      const second = cue(2000, 3000);
      const index = createCueIndex([first, second]);

      expect(index.activeAt(timeMs, DEFAULT_TIMING)).toEqual([
        timeMs < 2000 ? first : second,
      ]);
    },
  );

  it("keeps the order of Cues with equal starts (SUB-19)", () => {
    const longer = cue(1000, 3000);
    const shorter = cue(1000, 2000);
    const index = createCueIndex([longer, shorter]);

    expect(index.activeAt(1500, DEFAULT_TIMING)).toEqual([longer, shorter]);
  });

  it("has nothing active without Cues", () => {
    expect(createCueIndex([]).activeAt(0, DEFAULT_TIMING)).toEqual([]);
  });

  // Shifted by -2000 the Cues are -1000 to 0 and -500 to 500.
  it("moves Cues to before 0, where only what lasts is seen (SUB-25)", () => {
    const over = cue(1000, 2000);
    const running = cue(1500, 2500);
    const index = createCueIndex([over, running]);
    const timing = { frameRate: null, offsetMs: -2000 };

    expect(index.activeAt(0, timing)).toEqual([running]);
  });

  it("brings back a Cue moved past the end of the video (SUB-38)", () => {
    // The video lasts 10 000 ms.
    const late = cue(12_000, 13_000);
    const index = createCueIndex([late]);

    expect(index.activeAt(10_000, DEFAULT_TIMING)).toEqual([]);
    expect(index.activeAt(9500, { frameRate: null, offsetMs: -3000 })).toEqual([
      late,
    ]);
  });

  it("does not read all Cues for a lookup (SUB-26)", () => {
    let reads = 0;
    // A second apart, each shown for half a second.
    const cues = Array.from({ length: 10_000 }, (_, i): Cue => ({
      get startMs() {
        reads += 1;
        return i * 1000;
      },
      get endMs() {
        reads += 1;
        return i * 1000 + 500;
      },
      runs: [],
    }));
    const index = createCueIndex(cues);
    reads = 0;

    const active = index.activeAt(9_998_100, DEFAULT_TIMING);

    // Comparing Cues reads their times too, so the count comes first.
    expect(reads).toBeLessThan(100);
    expect(active).toEqual([cues[9998]]);
  });
});
