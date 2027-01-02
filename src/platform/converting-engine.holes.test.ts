// Files whose timestamps jump forward by minutes, in the engine that converts: a recording
// that was cut or lost its signal, and a sound whose scale is wrong. The hole stays as the
// file tells it: the last picture stays, and there is silence.
import { describe, expect, it } from "vitest";
import { read } from "../core/observable.ts";
import type { Playback } from "../core/player-engine.ts";
import { heardHertz } from "./testing/heard-tone.ts";
import { collectBuffers } from "./testing/media-buffers.ts";
import {
  repeatedSoundStream,
  repeatedTransportStream,
} from "./testing/repeated-clip.ts";
import { untilShown } from "./testing/shown-colour.ts";
import {
  SLOW_SOUND_SECONDS,
  videoWithSlowSound,
} from "./testing/slow-sound.ts";
import { shownNumber } from "./testing/test-picture.ts";
import { openConverted, reach } from "./testing/video-harness.ts";

/** The number of the last picture of the clips. */
const LAST_PICTURE = 49;

/** Whether playback has got to `ms`, or will never do so. */
const isAt =
  (ms: number) =>
  ({ timeMs, error }: Playback) =>
    timeMs > ms || error !== null;

it("plays a picture whose sound is due minutes apart", async () => {
  const { engine, video } = await openConverted(await videoWithSlowSound());

  await engine.play();
  await reach(engine, ({ ended, error }) => ended || error !== null);

  const { durationMs, error } = read(engine.playback);
  expect(error).toBeNull();
  expect(await shownNumber(video)).toBe(LAST_PICTURE);
  expect(durationMs! / 1000).toBeCloseTo(SLOW_SOUND_SECONDS, 1);
});

/** The clip lasts for two seconds, and comes again after so many. */
const AGAIN_AT = 400;

/** Seconds of sound that may be ready ahead of the position. */
const MOST_AHEAD = 32;

/** Pictures by which a clip may be apart from its timestamps, which start with sound. */
const PICTURES_APART = 1;

/** Recordings of each way to the page. */
const RECORDINGS = [
  ["that is converted", "mpeg2-dts.ts"],
  ["that is repackaged", "h264-aac.ts"],
] as const;

describe.each(RECORDINGS)("a sound in a recording %s", (_, name) => {
  it("is heard when it goes on long after the last picture", async () => {
    const { engine, video } = await openConverted(
      await repeatedSoundStream(name, { times: 16, every: 2.5 }),
    );

    engine.seekTo(1500);
    await engine.play();
    await reach(engine, isAt(2500));
    engine.seekTo(37_400);
    await reach(engine, isAt(37_700));
    const hertz = await heardHertz(video);
    await reach(engine, ({ ended, error }) => ended || error !== null);

    const { durationMs, error } = read(engine.playback);
    expect(error).toBeNull();
    expect(hertz).toBeGreaterThan(420);
    expect(hertz).toBeLessThan(460);
    expect(await shownNumber(video)).toBe(LAST_PICTURE);
    expect(durationMs! / 1000).toBeCloseTo(39.5, 1);
  });
});

describe.each(RECORDINGS)("a hole of minutes in a recording %s", (_, name) => {
  /** The clip twice, with the hole between. */
  const open = async () =>
    openConverted(
      await repeatedTransportStream(name, { times: 2, every: AGAIN_AT }),
    );

  it("is played with the last picture and silence", async () => {
    const buffers = collectBuffers();
    const { engine, video } = await open();

    engine.seekTo(1500);
    await engine.play();
    await reach(engine, isAt(2500));

    const hertz = await heardHertz(video);
    expect(read(engine.playback).error).toBeNull();
    expect(hertz).toBeNull();
    expect(await shownNumber(video)).toBe(LAST_PICTURE);
    const { buffered } = buffers[1]!;
    const ahead = buffered.end(buffered.length - 1) - video.currentTime;
    expect(ahead).toBeGreaterThan(5);
    expect(ahead).toBeLessThan(MOST_AHEAD);
  });

  it("is played out of after a seek into it", async () => {
    const buffers = collectBuffers();
    const { engine, video } = await open();

    engine.seekTo(100_000);
    // It is pending while nothing is there to be played, which `reach` tells better.
    void engine.play();
    await reach(engine, isAt(100_300));
    engine.seekTo((AGAIN_AT - 1) * 1000);
    await reach(engine, isAt((AGAIN_AT - 1) * 1000 + 300));
    const shownInside = await shownNumber(video);
    const { buffered } = buffers[1]!;
    const held = buffered.end(buffered.length - 1) - buffered.start(0);
    await reach(engine, isAt(AGAIN_AT * 1000 + 300));
    const hertz = await heardHertz(video);

    expect(read(engine.playback).error).toBeNull();
    expect(shownInside).toBe(LAST_PICTURE);
    expect(held).toBeLessThan(MOST_AHEAD);
    expect(hertz).toBeGreaterThan(420);
    expect(hertz).toBeLessThan(460);
  });

  it("shows and plays what is behind it", async () => {
    const { engine, video } = await open();

    await untilShown(video, () => engine.seekTo(AGAIN_AT * 1000 + 1020));
    const apart = (await shownNumber(video)) - 25;
    await engine.play();
    const hertz = await heardHertz(video);

    expect(Math.abs(apart)).toBeLessThanOrEqual(PICTURES_APART);
    expect(hertz).toBeGreaterThan(420);
    expect(hertz).toBeLessThan(460);
    expect(read(engine.playback).error).toBeNull();
  });
});
