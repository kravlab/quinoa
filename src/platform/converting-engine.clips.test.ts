// Every clip of an old format in the engine that converts: it opens, and shows and lets
// be heard what scripts/old-video-fixtures.ts has put into it (D23, D29).
import { describe, expect, it } from "vitest";
import { read } from "../core/observable.ts";
import { heardHertz } from "./testing/heard-tone.ts";
import { shownColour, untilShown } from "./testing/shown-colour.ts";
import { shownNumber, shownPixels } from "./testing/test-picture.ts";
import { oldFixtureNames, oldVideoFixture } from "./testing/video-files.ts";
import {
  never,
  reach,
  startConvertingEngine,
} from "./testing/video-harness.ts";

/** What a clip shows, and what is asked of it. */
interface Clip {
  readonly size: readonly [width: number, height: number];
  readonly seconds: number;
  /** Tells what is shown, in a way that depends on the time. */
  readonly look: (video: HTMLVideoElement) => unknown;
  /** What `look` has to give at 500 ms and at 1505 ms. */
  readonly shown: readonly [early: unknown, late: unknown];
  /** The frequency of the sound in Hz; null for a mix of several. */
  readonly hertz: number | null;
}

/** ms that the duration may differ: sound and picture of a clip end that far apart. */
const DURATION_TOLERANCE = 100;

/** The part of a frequency by which it may differ: one wave of those counted. */
const HERTZ_TOLERANCE = 0.04;

/**
 * The short clips with the moving test picture and its tone. Some containers start with
 * the sound, so that the picture comes up to 43 ms later than in the others.
 */
const short = (shown: Clip["shown"] = [12, 37]): Clip => ({
  size: [160, 90],
  seconds: 2,
  look: shownNumber,
  shown,
  hertz: 440,
});

/**
 * The number, modulo 20, of the picture of the interlaced clip that `video` shows, by
 * where the white bar is. It moves by 16 of 720 columns from field to field, two of
 * which make a picture, and starts again after 640.
 */
function numberByBar(video: HTMLVideoElement): number {
  const { videoWidth: width, videoHeight: height } = video;
  const pixels = shownPixels(video);
  const middle = height / 2;
  const row = pixels.slice(middle * width * 4, (middle + 1) * width * 4);
  const reds = row.filter((_, at) => at % 4 === 0);
  const column = (reds.findIndex((red) => red > 127) / width) * 720;
  return Math.floor(Math.round(column / 16) / 2);
}

/** The clips of the size that phones used, which H.263 takes. */
const PHONE: Clip = {
  ...short(),
  size: [176, 144],
  // The test picture at this size, as ffmpeg draws it there: another one.
  look: (video) => shownColour(video, 80, 72),
  shown: ["cyan", "yellow"],
};

/** What is known of every clip. */
const clips: Record<string, Clip> = {
  "clock-xvid-mp3.avi": {
    ...short(),
    seconds: 8,
    look: shownColour,
    shown: ["red", "lime"],
  },
  "flv1-adpcm.flv": short(),
  "h263-aac.3gp": PHONE,
  "h263p-aac-main.mkv": PHONE,
  "h264-aac.flv": short([11, 37]),
  "h264-aac.ts": short([11, 37]),
  "h264-ac3.mkv": short(),
  "interlaced-ac3-51.vob": {
    size: [1024, 576],
    seconds: 2,
    look: numberByBar,
    shown: [12, 37 % 20],
    hertz: null,
  },
  "mjpeg-pcm-u8.avi": short(),
  "mpeg1-mp2.mpg": short(),
  "mpeg2-aac-latm.ts": short([11, 37]),
  "mpeg2-dts.ts": short(),
  "mpeg2-lpcm.m2ts": short(),
  "mpeg2-lpcm.vob": short(),
  "mpeg2-mlp.mkv": short(),
  "mpeg4-adpcm-g726.mkv": short(),
  "mpeg4-adpcm-ima-qt.mov": short(),
  "mpeg4-adpcm-yamaha.avi": short(),
  "mpeg4-eac3.mp4": short(),
  "mpeg4-pcm-alaw.avi": short(),
  "mpeg4-pcm-f32le.avi": short(),
  "mpeg4-pcm-mulaw.avi": short(),
  "mpeg4-pcm-s16be.mov": short(),
  "mpeg4-pcm-s24le.mkv": short(),
  "mpeg4-pcm-s32le.avi": short(),
  "mpeg4-pcm.divx": short(),
  "mpeg4-truehd.mkv": short(),
  "msmpeg4v2-adpcm-ms.avi": short(),
  "msmpeg4v3-adpcm-ima.avi": short(),
  "theora-vorbis.ogv": short(),
  "wmv1-wmav1.wmv": short([11, 36]),
  "wmv2-wmav2.asf": short([11, 36]),
};

describe("the clips of old formats in ConvertingEngine", () => {
  it("are all described here", () => {
    expect(Object.keys(clips)).toEqual(oldFixtureNames);
  });

  it.each(Object.entries(clips))("plays %s", async (name, clip) => {
    const { engine, container } = startConvertingEngine();
    engine.showIn(container);
    await engine.open(await oldVideoFixture(name), never());
    const video = container.querySelector("video")!;
    /** What is shown once the engine has moved to `ms`. */
    const shownAt = async (ms: number) => {
      await untilShown(video, () => engine.seekTo(ms));
      return clip.look(video);
    };

    const [width, height] = clip.size;
    expect([video.videoWidth, video.videoHeight]).toEqual([width, height]);
    expect(read(engine.playback).pictureSize).toEqual({ width, height });
    expect([await shownAt(500), await shownAt(1505)]).toEqual(clip.shown);

    await shownAt(1000);
    await engine.play();
    await reach(engine, ({ timeMs }) => timeMs > 1200);
    const hertz = await heardHertz(video);
    const expected = clip.hertz ?? hertz ?? NaN;
    expect(Math.abs(hertz! / expected - 1)).toBeLessThan(HERTZ_TOLERANCE);

    // The file may tell less than it has; by now all of it is converted.
    const { durationMs, error } = read(engine.playback);
    expect(error).toBeNull();
    expect(Math.abs(durationMs! - clip.seconds * 1000)).toBeLessThan(
      DURATION_TOLERANCE,
    );
  });
});
