// Seeks of the engine that converts in files whose picture is only repackaged (D8, D10).
// The `<video>` decodes it from the keyframe before the position, in the order that the
// file has; most of the pictures of the clips are made from later ones.
import { describe, expect, it } from "vitest";
import { read } from "../core/observable.ts";
import type { LocalFile } from "./local-file.ts";
import { mp3InMatroska } from "./testing/mp3-in-matroska.ts";
import {
  repeatedMatroska,
  repeatedTransportStream,
} from "./testing/repeated-clip.ts";
import { untilShown } from "./testing/shown-colour.ts";
import { secondsOfSound } from "./testing/sound-length.ts";
import { shownNumber } from "./testing/test-picture.ts";
import { secondsOfLowTone } from "./testing/tone-change.ts";
import {
  never,
  reach,
  startConvertingEngine,
} from "./testing/video-harness.ts";

/** An engine that has opened `file` and is shown, with its `<video>` element. */
async function open(file: LocalFile) {
  const { engine, container } = startConvertingEngine();
  engine.showIn(container);
  await engine.open(file, never());
  return { engine, video: container.querySelector("video")! };
}

/** Longer than what is converted ahead, so that a seek gets outside of it. */
const EVERY = 2.5;
const REPEATED = { times: 30, every: EVERY };

/** Seconds; less than the delay of any encoder, which would show if it were left in. */
const IN_STEP = 0.006;

/** As `IN_STEP`, behind a hole that is filled with whole pieces of silence. */
const IN_STEP_BEHIND_HOLE = 0.015;

/**
 * The files, each with the clip anew every 2.5 s: which picture is shown at a position
 * in ms, and when the tone ends in the clip, in seconds, as FFmpeg decodes it.
 */
const files = [
  {
    what: "a picture and a sound that are repackaged",
    make: () => repeatedTransportStream("h264-aac.ts", REPEATED),
    // The first picture comes 21 ms after the first sound.
    pictures: [
      [540, 12],
      [1500, 36],
      [63_200, 16],
      [3600, 26],
      [62_530, 0],
      [300, 6],
    ],
    toneEnd: 2.0213,
  },
  {
    what: "a picture that is repackaged and a sound that is converted",
    make: () => repeatedMatroska("h264-ac3.mkv", REPEATED),
    pictures: [
      [540, 13],
      [1500, 37],
      [63_200, 17],
      [3600, 27],
      [62_530, 0],
      [300, 7],
    ],
    toneEnd: 2.0003,
  },
] as const;

describe("the stretch that ConvertingEngine keeps behind the position", () => {
  it("begins at a keyframe, so that all of it can be shown", async () => {
    const { engine, video } = await open(await files[0].make());

    engine.setSpeed(16);
    await engine.play();
    await reach(engine, ({ timeMs }) => timeMs > 45_000);
    engine.pause();

    const kept = video.buffered.start(0);
    expect(kept).toBeGreaterThan(5);
    await untilShown(video, () => engine.seekTo(kept * 1000 + 300));
    // A keyframe is the first picture of the clip or the one after 1 s.
    expect([7, 32]).toContain(await shownNumber(video));
    expect(video.buffered.start(0)).toBe(kept);
  });
});

// Matroska does not tell when a picture is decoded, without which FFmpeg does not count
// one that others are made of later.
it("begins with the picture when the sound starts later", async () => {
  const { engine, video } = await open(
    // Its tone changes 1.023 s after its start.
    await mp3InMatroska([{ from: 3, to: 4.992, at: 1.008 }], "h264-ac3.mkv"),
  );

  await untilShown(video, () => engine.seekTo(540));
  expect(await shownNumber(video)).toBe(13);
  engine.seekTo(1700);
  const low = await secondsOfLowTone(video, () => engine.play());

  expect(Math.abs(1.7 + low - 2.031)).toBeLessThan(IN_STEP);
  expect(read(engine.playback).durationMs! / 1000).toBeCloseTo(4, 1);
});

describe.each(files)("$what in ConvertingEngine", (file) => {
  it("shows exactly the asked picture forward, backward and far away", async () => {
    const { engine, video } = await open(await file.make());

    const shown: number[] = [];
    for (const [ms] of file.pictures) {
      await untilShown(video, () => engine.seekTo(ms));
      shown.push(await shownNumber(video));
    }

    expect(shown).toEqual(file.pictures.map(([, number]) => number));
  });

  it("keeps sound and picture in step after every seek", async () => {
    const { engine, video } = await open(await file.make());

    // In the converted stretch, far behind it, and before it again.
    for (const start of [1.7, 62.5 + 1.6, 2.5 + 1.5]) {
      engine.seekTo(start * 1000);
      const heard = await secondsOfSound(video, () => engine.play());
      engine.pause();
      const toneEnd = Math.floor(start / EVERY) * EVERY + file.toneEnd;
      expect(Math.abs(start + heard - toneEnd)).toBeLessThan(IN_STEP);
    }
  });

  it("is silent where the file has no sound, and goes on in step", async () => {
    const { engine, video } = await open(await file.make());

    engine.seekTo(1700);
    // To the end of the next tone, half a second without any packet between them.
    const heard = await secondsOfSound(video, () => engine.play(), 2);

    const toneEnd = EVERY + file.toneEnd;
    expect(Math.abs(1.7 + heard - toneEnd)).toBeLessThan(IN_STEP_BEHIND_HOLE);
  });
});
