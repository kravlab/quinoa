// What the engine that converts still plays on a device that lacks an encoder (D9,
// OPEN-18).
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { read } from "../core/observable.ts";
import { untilShown } from "./testing/shown-colour.ts";
import { heardHertz, heardTone } from "./testing/heard-tone.ts";
import { shownNumber } from "./testing/test-picture.ts";
import { oldVideoFixture } from "./testing/video-files.ts";
import {
  never,
  reach,
  startConvertingEngine,
} from "./testing/video-harness.ts";
// As Workers, since Vitest changes the imports of what belongs to the page.
import WITHOUT_AUDIO_ENCODER from "./worker/testing/without-audio-encoder.ts?worker&url";
import WITHOUT_VIDEO_ENCODER from "./worker/testing/without-video-encoder.ts?worker&url";

/** Has the page start the script at `url` in the place of the conversion Worker. */
function startInstead(url: string): void {
  const BrowserWorker = Worker;
  vi.stubGlobal(
    "Worker",
    class extends BrowserWorker {
      /** Takes the options as they are. */
      constructor(_: string | URL, options?: WorkerOptions) {
        super(url, options);
      }
    },
  );
  onTestFinished(() => void vi.unstubAllGlobals());
}

/** An engine that opens the clip `name` on a device whose Worker has this script. */
function start(url: string, name: string) {
  startInstead(url);
  const { engine, container } = startConvertingEngine();
  engine.showIn(container);
  return {
    engine,
    video: container.querySelector("video")!,
    opening: oldVideoFixture(name).then((file) => engine.open(file, never())),
  };
}

describe("ConvertingEngine without a video encoder", () => {
  it("plays a picture that is only repackaged, with converted sound", async () => {
    const { engine, video, opening } = start(
      WITHOUT_VIDEO_ENCODER,
      "h264-ac3.mkv",
    );
    await opening;

    await untilShown(video, () => engine.seekTo(500));
    expect(await shownNumber(video)).toBe(12);
    await engine.play();
    await reach(engine, ({ timeMs }) => timeMs > 700);
    expect(Math.abs((await heardHertz(video))! - 440)).toBeLessThan(20);
  });

  it("refuses a picture that has to be encoded", async () => {
    const { opening } = start(WITHOUT_VIDEO_ENCODER, "mpeg2-lpcm.vob");

    await expect(opening).rejects.toMatchObject({ reason: "unsupported" });
  });
});

describe("ConvertingEngine without an audio encoder", () => {
  it("plays a converted picture without its sound", async () => {
    const { engine, video, opening } = start(
      WITHOUT_AUDIO_ENCODER,
      "mpeg2-lpcm.vob",
    );
    await opening;

    expect(read(engine.currentAudioTrack)).toBeNull();
    expect(engine.audioTracks()).toMatchObject([{ playable: false }]);
    await untilShown(video, () => engine.seekTo(500));
    expect(await shownNumber(video)).toBe(12);
    await engine.play();
    await reach(engine, ({ ended }) => ended);
    expect(read(engine.playback).error).toBeNull();
  });

  it("plays a converted picture with an MP3 sound, which is only repackaged", async () => {
    const { engine, video, opening } = start(
      WITHOUT_AUDIO_ENCODER,
      "clock-xvid-mp3.avi",
    );
    await opening;

    expect(read(engine.currentAudioTrack)).toBe(1);
    expect(engine.audioTracks()).toMatchObject([{ playable: true }]);
    engine.seekTo(1000);
    await engine.play();
    await reach(engine, ({ timeMs }) => timeMs > 1100);
    expect(await heardTone(video)).toBe(440);
    engine.seekTo(6000);
    await reach(engine, ({ timeMs }) => timeMs > 6100);
    expect(await heardTone(video)).toBe(1760);
    expect(read(engine.playback).error).toBeNull();
  });
});
