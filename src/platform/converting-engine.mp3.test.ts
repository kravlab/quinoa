// MP3 in the engine that converts (D10). Its frames tell no time and may need those before
// them, which shows where a file has no sound for a while.
import { expect, it, onTestFinished, vi } from "vitest";
import { read } from "../core/observable.ts";
import { heardTone } from "./testing/heard-tone.ts";
import { mp3InMatroska, PICTURE_SECONDS } from "./testing/mp3-in-matroska.ts";
import { soundsIn } from "./testing/sound-length.ts";
import { secondsOfLowTone } from "./testing/tone-change.ts";
import { oldVideoFixture } from "./testing/video-files.ts";
import { openConverted, reach } from "./testing/video-harness.ts";

/** Where the tone changes in the clock clip, in seconds, as FFmpeg decodes it. */
const TONE_CHANGE = 4.023;

/** The height of its waves, and what no flaw of a decoder adds to them. */
const LOUDEST = 0.15;

/** Seconds; less than the delay of any encoder. */
const IN_STEP = 0.006;

/** Seconds of two sounds with a hole between them, and from one to the other. */
const PIECE = 0.984;
const APART = 1.512;

/** Seconds of sound that may be missing where a file goes on after a cut. */
const MOST_MISSING = 0.2;

it("is silent in a hole of an MP3 sound, and goes on in step", async () => {
  const { engine, video } = await openConverted(
    await mp3InMatroska([
      { from: 0, to: PIECE, at: 0 },
      { from: 4.8, to: 4.8 + PIECE, at: APART },
    ]),
  );

  const { spans, peak } = await soundsIn(video, () => engine.play(), 3);
  await reach(engine, ({ ended, error }) => ended || error !== null);

  // What a frame ends with is heard a little after it, the same way for both.
  const [[, firstEnd], [secondStart, secondEnd]] = spans as [
    [number, number],
    [number, number],
  ];
  const missing = secondEnd - secondStart - PIECE;
  expect(spans).toHaveLength(2);
  expect(Math.abs(secondEnd - firstEnd - APART)).toBeLessThan(IN_STEP);
  expect(Math.abs(missing)).toBeLessThan(MOST_MISSING);
  expect(peak).toBeLessThan(LOUDEST);
  expect(read(engine.playback).error).toBeNull();
});

it("plays an MP3 sound in step that starts after the picture", async () => {
  const { engine, video } = await openConverted(
    await mp3InMatroska([{ from: 3, to: 4.992, at: 1.008 }]),
  );
  await vi.waitUntil(
    () => video.buffered.length > 0 && video.buffered.end(0) >= PICTURE_SECONDS,
  );
  expect(video.buffered.length).toBe(1);
  expect(video.buffered.start(0)).toBe(0);

  engine.seekTo(1700);
  const low = await secondsOfLowTone(video, () => engine.play());

  const change = TONE_CHANGE - 3 + 1.008;
  expect(Math.abs(1.7 + low - change)).toBeLessThan(IN_STEP);
});

it("converts an MP3 sound that the browser does not take as it is", async () => {
  const types: string[] = [];
  const { isTypeSupported } = MediaSource;
  const { addSourceBuffer } = MediaSource.prototype;
  MediaSource.isTypeSupported = (type) =>
    type !== "audio/mpeg" && isTypeSupported.call(MediaSource, type);
  MediaSource.prototype.addSourceBuffer = function (type) {
    types.push(type);
    return addSourceBuffer.call(this, type);
  };
  onTestFinished(() => {
    MediaSource.isTypeSupported = isTypeSupported;
    MediaSource.prototype.addSourceBuffer = addSourceBuffer;
  });
  const { engine, video } = await openConverted(
    await oldVideoFixture("clock-xvid-mp3.avi"),
  );

  engine.seekTo(6000);
  await engine.play();
  await reach(engine, ({ timeMs }) => timeMs > 6100);

  expect(await heardTone(video)).toBe(1760);
  expect(types).toHaveLength(2);
  expect(types).not.toContain("audio/mpeg");
});
