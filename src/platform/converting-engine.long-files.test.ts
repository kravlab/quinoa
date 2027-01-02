// Files as long as a film in the engine that converts (PLAY-29).
import { describe, expect, it } from "vitest";
import { read } from "../core/observable.ts";
import { AVI_EVERY, repeatedClock } from "./testing/repeated-avi.ts";
import {
  colourAfter,
  shownColour,
  type Colour,
} from "./testing/shown-colour.ts";
import { openConverted, reach } from "./testing/video-harness.ts";

/** Copies of the clip that make two hours. */
const TIMES = 900;

/** Milliseconds that a seek may take on a loaded machine. */
const SOON = 5000;

describe("an AVI of two hours", () => {
  it.each([
    ["with its index at the end", true],
    ["whose download was broken off before the index", false],
  ])("%s shows the asked picture soon, wherever it is", async (_, hasIndex) => {
    const { engine, video } = await openConverted(
      await repeatedClock({ times: TIMES, hasIndex }),
    );
    const shown: Colour[] = [];
    let slowest = 0;

    for (const [copy, second] of [
      [450, 2.5],
      [899, 5.96],
      [200, 6.02],
      [899, 7.9],
      [0, 1.5],
    ] as const) {
      const start = performance.now();
      const ms = (copy * AVI_EVERY + second) * 1000;
      shown.push(await colourAfter(video, () => engine.seekTo(ms)));
      slowest = Math.max(slowest, performance.now() - start);
    }

    expect(shown).toEqual(["blue", "cyan", "white", "black", "lime"]);
    expect(slowest).toBeLessThan(SOON);
    const { durationMs } = read(engine.playback);
    expect(durationMs! / 1000).toBeCloseTo(TIMES * AVI_EVERY, 0);
  });

  it("ends when its last picture has been shown", async () => {
    const { engine, video } = await openConverted(
      await repeatedClock({ times: TIMES, hasIndex: true }),
    );
    const end = TIMES * AVI_EVERY;
    await colourAfter(video, () => engine.seekTo((end - 3) * 1000));
    await engine.play();
    const start = performance.now();

    await reach(engine, ({ ended }) => ended);

    const seconds = (performance.now() - start) / 1000;
    expect(seconds).toBeGreaterThan(2.7);
    expect(seconds).toBeLessThan(4);
    expect(shownColour(video)).toBe("black");
    const { timeMs, durationMs } = read(engine.playback);
    expect(timeMs).toBe(durationMs);
  });
});
