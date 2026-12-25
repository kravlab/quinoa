// Where "previous", "next" and "start of the current Cue" seek to (PLAY-7,
// SUB-19, SUB-24, SUB-25, SUB-38).
import { describe, expect, it } from "vitest";
import { DEFAULT_TIMING } from "../testing/default-timing.ts";
import { cueSeekTarget, type CueMove } from "./cue-navigation.ts";
import type { Cue } from "./model.ts";
import type { TrackTiming } from "./timing.ts";

/** A Cue without text: only its times matter here. */
const cue = (startMs: number, endMs: number): Cue => ({
  startMs,
  endMs,
  runs: [],
});

/** Three Cues with a gap after each. */
const APART = [cue(1000, 2000), cue(3000, 4000), cue(5000, 6000)];

/** What a move gives among `cues`; APART in a 10 s video unless said. */
const target = (
  move: CueMove,
  timeMs: number,
  {
    cues = APART,
    timing = DEFAULT_TIMING,
    durationMs = 10_000,
  }: {
    cues?: readonly Cue[];
    timing?: TrackTiming;
    durationMs?: number | null;
  } = {},
) => cueSeekTarget(move, cues, timing, timeMs, durationMs);

describe("next Cue", () => {
  it("is the first one before it has started", () => {
    expect(target("next", 0)).toBe(1001);
  });

  it.each([
    { where: "inside a Cue", timeMs: 1500 },
    { where: "in the gap after it", timeMs: 2500 },
  ])("is the following one $where", ({ timeMs }) => {
    expect(target("next", timeMs)).toBe(3001);
  });

  it.each([5000, 5500, 7000])("is none at %s, with no Cue later", (timeMs) => {
    expect(target("next", timeMs)).toBeNull();
  });

  // Corrected by 25 / 50 the Cue of 3001 starts at 1500.5, then is shifted by 100.
  it("is found and sought on mapped times, unrounded (SUB-24)", () => {
    const timing = { frameRate: { source: 25, target: 50 }, offsetMs: 100 };
    const cues = [cue(3001, 4000)];

    expect(target("next", 1600, { cues, timing })).toBe(1601.5);
    expect(target("next", 1600.5, { cues, timing })).toBeNull();
  });
});

// A Cue 1 ms long inside a long one: 1 ms after its start it is already over.
const SHORT = [cue(1000, 10_000), cue(2000, 2001)];

describe("a Cue shorter than 2 ms", () => {
  it("is sought at its middle", () => {
    expect(target("next", 1500, { cues: SHORT })).toBe(2000.5);
  });

  it("is still the reference Cue at the time sought", () => {
    expect(target("start-of-current", 2000.5, { cues: SHORT })).toBe(2000.5);
    expect(target("previous", 2000.5, { cues: SHORT })).toBe(1001);
  });

  // 2 ms in the file, 1 ms once corrected by 25 / 50.
  it("is measured on mapped times", () => {
    const timing = { frameRate: { source: 25, target: 50 }, offsetMs: 0 };
    const cues = [cue(3000, 3002)];

    expect(target("next", 0, { cues, timing })).toBe(1500.5);
  });

  it("is not one that lasts exactly 2 ms, sought at its start plus 1", () => {
    expect(target("next", 0, { cues: [cue(2000, 2002)] })).toBe(2001);
  });
});

// The video of these lasts 10 000 ms (SUB-38).
describe("next Cue at the end of the video", () => {
  it.each([
    { where: "just before the end", startMs: 9999, expected: 10_000 },
    { where: "at the end", startMs: 10_000, expected: null },
    { where: "past the end", startMs: 12_000, expected: null },
  ])("gives $expected for a Cue that starts $where", (row) => {
    const cues = [cue(row.startMs, 13_000)];

    expect(target("next", 0, { cues })).toBe(row.expected);
  });

  it("has no limit while the duration is unknown", () => {
    const cues = [cue(12_000, 13_000)];

    expect(target("next", 0, { cues, durationMs: null })).toBe(12_001);
  });
});

describe("start of the current Cue", () => {
  it("is the start of the Active Cue", () => {
    expect(target("start-of-current", 3500)).toBe(3001);
  });

  it.each([
    { where: "in the gap after it", timeMs: 4500, expected: 3001 },
    { where: "after the last Cue", timeMs: 7000, expected: 5001 },
    { where: "before the first Cue", timeMs: 500, expected: null },
  ])("gives $expected $where", ({ timeMs, expected }) => {
    expect(target("start-of-current", timeMs)).toBe(expected);
  });
});

// A long Cue with two short ones inside it, then one more.
const LONG = [
  cue(1000, 9000),
  cue(2000, 3000),
  cue(4000, 5000),
  cue(9500, 9800),
];

describe("the reference Cue among Cues that overlap (SUB-19)", () => {
  it("is the last Active Cue in model order", () => {
    expect(target("start-of-current", 4500, { cues: LONG })).toBe(4001);
    expect(target("start-of-current", 3500, { cues: LONG })).toBe(1001);
  });

  // At 9200 the long Cue has ended after both short ones.
  it("is the one that ended last while none is active", () => {
    expect(target("start-of-current", 9200, { cues: LONG })).toBe(1001);
  });
});

describe("the Cues that ended together", () => {
  it("make the later in model order the reference Cue", () => {
    const cues = [cue(1000, 3000), cue(2000, 3000)];

    expect(target("start-of-current", 3500, { cues })).toBe(2001);
  });
});

describe("previous Cue", () => {
  it.each([
    { where: "inside a Cue", timeMs: 5500, expected: 3001 },
    { where: "in the gap after it", timeMs: 4500, expected: 1001 },
    { where: "after the last Cue", timeMs: 7000, expected: 3001 },
  ])("is the one before the reference Cue $where", ({ timeMs, expected }) => {
    expect(target("previous", timeMs)).toBe(expected);
  });

  it.each([
    { where: "before the first Cue", timeMs: 500 },
    { where: "at the first Cue", timeMs: 1001 },
  ])("is none $where", ({ timeMs }) => {
    expect(target("previous", timeMs)).toBeNull();
  });
});

/**
 * Where "previous" goes from `timeMs` on, pressed until it does nothing; ten
 * times at most.
 */
function repeatedPrevious(timeMs: number, cues: readonly Cue[]): number[] {
  const targets: number[] = [];
  let next = target("previous", timeMs, { cues });
  while (next !== null && targets.length < 10) {
    targets.push(next);
    next = target("previous", next, { cues });
  }
  return targets;
}

describe("repeated previous Cue among Cues that start together", () => {
  it.each([
    { starts: "at the same time", offsets: [0, 0, 0], targets: [1001, 501] },
    {
      starts: "1 ms apart",
      offsets: [0, 1, 2],
      targets: [1003, 1001, 501],
    },
    {
      starts: "2 ms apart",
      offsets: [0, 2, 4],
      targets: [1005, 1003, 1001, 501],
    },
  ])(
    "always moves back to the first Cue, for Cues that start $starts",
    ({ offsets, targets }) => {
      const cues = [
        cue(500, 600),
        ...offsets.map((ms) => cue(1000 + ms, 2000)),
        cue(3000, 4000),
      ];

      expect(repeatedPrevious(3500, cues)).toEqual(targets);
    },
  );
});

// Shifted by -5000 the Cues are -4000 to -3000, -2000 to 0, -1000 to 1000 and
// 3000 to 4000 (SUB-25).
describe("Cues moved to before 0 by the offset", () => {
  const moved = {
    cues: [cue(1000, 2000), cue(3000, 5000), cue(4000, 6000), cue(8000, 9000)],
    timing: { frameRate: null, offsetMs: -5000 },
  };

  it.each([
    { move: "previous", timeMs: 3500, expected: -999 },
    { move: "previous", timeMs: 500, expected: null },
    { move: "start-of-current", timeMs: 0, expected: -999 },
    { move: "next", timeMs: 0, expected: 3001 },
  ] as const)(
    "are skipped by $move at $timeMs, which gives $expected",
    ({ move, timeMs, expected }) => {
      expect(target(move, timeMs, moved)).toBe(expected);
    },
  );

  it("are no reference Cue, also for one that ends at 0", () => {
    const cues = [cue(3000, 5000)];

    expect(target("start-of-current", 0, { ...moved, cues })).toBeNull();
  });
});

describe("a track without Cues", () => {
  it.each(["previous", "start-of-current", "next"] as const)(
    "gives nothing to %s",
    (move) => {
      expect(target(move, 1000, { cues: [] })).toBeNull();
    },
  );
});
