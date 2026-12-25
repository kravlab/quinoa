// Cue navigation through the commands of the app (PLAY-7, PLAY-24, Appendix B).
import { describe, expect, it } from "vitest";
import type { PlainCommandId } from "./commands.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { withBrokenVideo } from "./testing/broken-video.ts";
import { playbackOf, withVideo } from "./testing/open-video.ts";
import { srtFile } from "./testing/srt-file.ts";

/** Track 1 of these tests: Cues from 1 s, 3 s and 5 s, each 1 s long. */
const trackOne = () =>
  srtFile(
    "one.srt",
    `1
00:00:01,000 --> 00:00:02,000
One

2
00:00:03,000 --> 00:00:04,000
Two

3
00:00:05,000 --> 00:00:06,000
Three
`,
  );

/** Track 2 of these tests: its first Cue starts at 0.5 s. */
const trackTwo = () =>
  srtFile(
    "two.srt",
    `1
00:00:00,500 --> 00:00:00,800
Jeden
`,
  );

/** The app with a 10 s video open, paused at 0, with Track 1 loaded. */
async function withTrackOne(): Promise<AppHarness> {
  const harness = await withVideo();
  await harness.pickFile(1, trackOne());
  return harness;
}

/** Every move of Cue navigation. */
const MOVES = ["cue.previous", "cue.next", "cue.start-of-current"] as const;

/** Runs a move of Cue navigation and gives the time of the video after it. */
function move(harness: AppHarness, id: PlainCommandId): number {
  harness.app.commands.run({ id });
  return playbackOf(harness).timeMs;
}

describe("Cue navigation among the Cues of a track", () => {
  it("goes on to the next Cues and back, 1 ms into each", async () => {
    const harness = await withTrackOne();

    expect(move(harness, "cue.next")).toBe(1001);
    expect(move(harness, "cue.next")).toBe(3001);
    expect(move(harness, "cue.previous")).toBe(1001);
    expect(move(harness, "cue.start-of-current")).toBe(1001);
  });

  it("returns to the start of the Cue shown now", async () => {
    const harness = await withTrackOne();
    harness.app.commands.run({ id: "play.seek-to", args: { ms: 3600 } });

    expect(move(harness, "cue.start-of-current")).toBe(3001);
  });
});

describe("the track that Cue navigation follows", () => {
  it("is Track 2 while Track 1 is not loaded", async () => {
    const harness = await withVideo();
    await harness.pickFile(2, trackTwo());

    expect(move(harness, "cue.next")).toBe(501);
  });

  it("is Track 2 while Track 1 is hidden, and Track 1 once shown", async () => {
    const harness = await withTrackOne();
    await harness.pickFile(2, trackTwo());
    /** Hides Track 1, or shows it again. */
    const toggle = () =>
      harness.app.commands.run({
        id: "sub.toggle-visible",
        args: { track: 1 },
      });

    toggle();
    expect(move(harness, "cue.next")).toBe(501);
    toggle();
    expect(move(harness, "cue.next")).toBe(1001);
  });

  it("is Track 2 also while both tracks are hidden", async () => {
    const harness = await withTrackOne();
    await harness.pickFile(2, trackTwo());
    for (const track of [1, 2] as const) {
      harness.app.commands.run({ id: "sub.toggle-visible", args: { track } });
    }

    expect(move(harness, "cue.next")).toBe(501);
  });
});

/** Runs the command that shifts the Subtitle offset of Track 1 by `ms`. */
const shiftTrackOne = (harness: AppHarness, ms: number) =>
  harness.app.commands.run({
    id: "sub.offset-step",
    args: { track: 1, ms },
  });

describe("the time that Cue navigation seeks to", () => {
  it("follows the Subtitle offset (SUB-31)", async () => {
    const harness = await withTrackOne();
    shiftTrackOne(harness, 500);

    expect(move(harness, "cue.next")).toBe(1501);
  });

  it("is 0 for a Cue that starts before the video", async () => {
    const harness = await withTrackOne();
    // The first Cue now runs from -0.5 s to 0.5 s of the video.
    shiftTrackOne(harness, -1500);
    harness.app.commands.run({ id: "play.seek-to", args: { ms: 200 } });

    expect(move(harness, "cue.start-of-current")).toBe(0);
  });
});

describe("Cue navigation and play or pause", () => {
  it("leaves a paused video paused and a playing one playing", async () => {
    const harness = await withTrackOne();

    harness.app.commands.run({ id: "cue.next" });
    expect(playbackOf(harness)).toMatchObject({ timeMs: 1001, paused: true });

    harness.app.commands.run({ id: "play.toggle" });
    await settled();
    harness.app.commands.run({ id: "cue.next" });
    harness.engine.advance(100);
    expect(playbackOf(harness)).toMatchObject({ timeMs: 3101, paused: false });
  });
});

describe("Cue navigation of a video that failed (PLAY-24)", () => {
  it("moves the position that Retry reopens at", async () => {
    const harness = await withBrokenVideo();
    await harness.pickFile(1, trackOne());

    expect(move(harness, "cue.next")).toBe(5001);
    harness.app.commands.run({ id: "play.retry" });
    await settled();

    expect(harness.engines).toHaveLength(2);
    expect(playbackOf(harness)).toMatchObject({ timeMs: 5001, paused: true });
  });
});

describe("Cue navigation with nothing to follow", () => {
  it("stays while Track 1 is hidden and Track 2 not loaded", async () => {
    const harness = await withTrackOne();
    harness.app.commands.run({ id: "play.seek-to", args: { ms: 3600 } });
    harness.app.commands.run({
      id: "sub.toggle-visible",
      args: { track: 1 },
    });

    for (const id of MOVES) expect(move(harness, id)).toBe(3600);
  });

  it("stays in a video without tracks", async () => {
    const harness = await withVideo();
    harness.app.commands.run({ id: "play.seek-to", args: { ms: 2000 } });

    for (const id of MOVES) expect(move(harness, id)).toBe(2000);
  });

  it("does nothing, and reports nothing, without a video", async () => {
    const harness = new AppHarness();

    for (const id of MOVES) harness.app.commands.run({ id });
    await settled();

    expect(harness.engines).toEqual([]);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([]);
  });
});
