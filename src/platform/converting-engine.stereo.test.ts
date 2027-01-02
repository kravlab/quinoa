// Converted sound is stereo in which every channel of the file is heard (PLAY-29).
import { expect, it } from "vitest";
import { heardByEars, type Ear } from "./testing/ear-levels.ts";
import { oldVideoFixture } from "./testing/video-files.ts";
import {
  never,
  reach,
  startConvertingEngine,
} from "./testing/video-harness.ts";

/** How loud each channel of the clips is, and one that is heard with both ears. */
const ALONE = 1 / 8;
const SHARED = ALONE * Math.SQRT1_2;

/** The part of a level by which it may differ, as codecs change it. */
const LEVEL_TOLERANCE = 0.05;

/** A tone is not heard below this level: what codecs add, 40 dB under the quietest. */
const SILENCE = SHARED / 100;

/** What the ears hear of the clip `name`, of tones of these frequencies. */
async function hear(name: string, tones: readonly number[]) {
  const { engine, container } = startConvertingEngine();
  engine.showIn(container);
  await engine.open(await oldVideoFixture(name), never());
  await engine.play();
  await reach(engine, ({ timeMs }) => timeMs > 300);
  return heardByEars(container.querySelector("video")!, tones);
}

/** Expects each tone at its level in one ear, where 0 is silence. */
function expectLevels({ levels }: Ear, expected: readonly number[]): void {
  expect(levels).toHaveLength(expected.length);
  for (const [at, level] of expected.entries()) {
    if (level === 0) expect(levels[at]).toBeLessThan(SILENCE);
    else {
      expect(Math.abs(levels[at]! / level - 1)).toBeLessThan(LEVEL_TOLERANCE);
    }
  }
}

it("mixes 5.1 so that every channel is heard on its side", async () => {
  // FL, FR, FC, BL and BR, and then what would be there if the waves were cut off: three
  // times each of them, and sums of them. The low tone of LFE is left out, as FFmpeg does.
  const channels = [300, 500, 700, 900, 1100];
  const flaws = [1500, 2100, 2700, 3300, 400, 800, 1300];

  const { left, right } = await hear("interlaced-ac3-51.vob", [
    ...channels,
    ...flaws,
  ]);

  const none = flaws.map(() => 0);
  // The surround channels are as loud as the one in the middle.
  expectLevels(left, [ALONE, 0, SHARED, SHARED, 0, ...none]);
  expectLevels(right, [0, ALONE, SHARED, 0, SHARED, ...none]);
  expect(Math.max(left.peak, right.peak)).toBeLessThan(1);
});

it("lets a single channel be heard on both sides", async () => {
  const { left, right } = await hear("mpeg2-lpcm.vob", [440, 1320]);

  expectLevels(left, [SHARED, 0]);
  expectLevels(right, [SHARED, 0]);
});
