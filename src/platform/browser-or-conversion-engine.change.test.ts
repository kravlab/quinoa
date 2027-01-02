// The engine of the app while it tries the browser and then Conversion: nobody outside
// learns of the change, and nothing of it is left behind (ADR 0005, D10).
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { DecoderState } from "../core/conversion-decoder.ts";
import { read } from "../core/observable.ts";
import { INITIAL_PLAYBACK, type Playback } from "../core/player-engine.ts";
import { FakeConversionDecoder } from "../core/testing/fake-conversion-decoder.ts";
import type { LocalFile } from "./local-file.ts";
import { runningWorkers } from "./testing/running-workers.ts";
import { oldVideoFixture, videoFixture } from "./testing/video-files.ts";
import { never, startEngineWith } from "./testing/video-harness.ts";

/** The engine on a device that stands like this with the decoder. */
const startIn = (state: DecoderState) =>
  startEngineWith(new FakeConversionDecoder({ state }));

/** What the elements in `container` are set to. */
const settingsIn = (container: HTMLElement) =>
  [...container.querySelectorAll("video")].map(
    ({ playbackRate, volume, muted }) => ({ playbackRate, volume, muted }),
  );

/** A file that the browser plays, and one that is converted. */
const files: readonly (readonly [string, () => Promise<LocalFile>])[] = [
  ["the browser plays", () => videoFixture("h264-aac.mp4")],
  ["is converted", () => oldVideoFixture("clock-xvid-mp3.avi")],
];

/** Resolves once the browser has refused the file, and Conversion tries it. */
const untilConverting = () =>
  vi.waitUntil(async () => (await runningWorkers()).length > 0, {
    timeout: 10_000,
    interval: 5,
  });

describe.each(files)("a file that %s", (_, load) => {
  it("has what was set before it was opened", async () => {
    const { engine, container } = startIn("present");
    engine.showIn(container);
    engine.setSpeed(1.5);
    engine.setVolume(0.25);
    engine.setMuted(false);

    await engine.open(await load(), never());

    expect(settingsIn(container)).toEqual([
      { playbackRate: 1.5, volume: 0.25, muted: false },
    ]);
  });

  it("has what was set while it was opened", async () => {
    const { engine, container } = startIn("present");
    engine.showIn(document.createElement("div"));
    engine.setSpeed(2);

    const opening = engine.open(await load(), never());
    engine.setSpeed(0.75);
    engine.setVolume(0.5);
    engine.setMuted(false);
    engine.showIn(container);
    await opening;

    expect(settingsIn(container)).toEqual([
      { playbackRate: 0.75, volume: 0.5, muted: false },
    ]);
  });

  it("is at the position that was set before", async () => {
    const { engine } = startIn("present");
    engine.seekTo(500);

    const opening = engine.open(await load(), never());
    engine.seekTo(1500);
    await opening;

    expect(read(engine.playback)).toMatchObject({ timeMs: 1500, paused: true });
  });

  it("tells its subscribers only of the video that has opened", async () => {
    const { engine } = startIn("present");
    const reported: Playback[] = [];
    onTestFinished(engine.playback.subscribe((one) => reported.push(one)));
    const heard: (number | null)[] = [];
    onTestFinished(engine.currentAudioTrack.subscribe((n) => heard.push(n)));

    const opening = engine.open(await load(), never());
    engine.setSpeed(1.5);
    await opening;

    const [before, ...later] = reported;
    expect(before).toEqual(INITIAL_PLAYBACK);
    expect(later.length).toBeGreaterThan(0);
    for (const { pictureSize } of later) {
      expect(pictureSize).toEqual({ width: 160, height: 90 });
    }
    expect(heard).toEqual(heard.length === 1 ? [null] : [null, 1]);
  });

  it("gives up when the engine is closed meanwhile", async () => {
    const { engine, container } = startIn("present");
    engine.showIn(container);

    const opening = engine.open(await load(), never());
    engine.close();

    await expect(opening).rejects.toMatchObject({ name: "AbortError" });
    expect(container.childElementCount).toBe(0);
    await expect.poll(runningWorkers).toEqual([]);
  });
});

describe("an engine that converts after the browser has refused", () => {
  it("converts when the decoder arrives while the file is looked into", async () => {
    const decoder = new FakeConversionDecoder({ state: "downloading" });
    const { engine } = startEngineWith(decoder);
    const file = await oldVideoFixture("clock-xvid-mp3.avi");
    const readRange = file.read.bind(file);
    vi.spyOn(file, "read").mockImplementation(async (offset, length) => {
      // The one byte read after a refusal tells a file that is gone, and comes
      // before the look into the file.
      if (length > 1) await decoder.download();
      return readRange(offset, length);
    });

    await engine.open(file, never());

    expect(read(engine.playback).pictureSize).toEqual({
      width: 160,
      height: 90,
    });
  });

  it("gives up when the signal fires", async () => {
    const { engine } = startIn("present");
    const file = await oldVideoFixture("clock-xvid-mp3.avi");
    const controller = new AbortController();
    const reason = { because: "another file" };

    const opening = engine.open(file, controller.signal);
    const ending = expect(opening).rejects.toBe(reason);
    await untilConverting();
    controller.abort(reason);

    await ending;
    await expect.poll(runningWorkers).toEqual([]);
    expect(read(engine.playback)).toEqual(INITIAL_PLAYBACK);
  });

  it("gives up when it is closed", async () => {
    const { engine, container } = startIn("present");
    engine.showIn(container);
    const file = await oldVideoFixture("clock-xvid-mp3.avi");

    const opening = engine.open(file, never());
    const ending = expect(opening).rejects.toMatchObject({
      name: "AbortError",
    });
    await untilConverting();
    engine.close();

    await ending;
    await expect.poll(runningWorkers).toEqual([]);
    expect(container.childElementCount).toBe(0);
  });

  it("ends the Workers when it is closed after the opening", async () => {
    const { engine } = startIn("present");
    await engine.open(await oldVideoFixture("clock-xvid-mp3.avi"), never());
    expect(await runningWorkers()).toContain("conversion-worker.ts");

    engine.close();

    await expect.poll(runningWorkers).toEqual([]);
  });
});

describe("an engine that waits for the device to look for the decoder", () => {
  it.each(["the signal fires", "it is closed"])(
    "gives up when %s",
    async (how) => {
      const { engine } = startIn("checking");
      const file = await oldVideoFixture("clock-xvid-mp3.avi");
      const controller = new AbortController();

      const opening = engine.open(file, controller.signal);
      const ending = expect(opening).rejects.toMatchObject({
        name: "AbortError",
      });
      // Longer than the browser takes to refuse the clip.
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (how === "it is closed") engine.close();
      else controller.abort();

      await ending;
    },
  );
});

describe("an engine without an open video", () => {
  it("has nothing to play, to pause or to switch", async () => {
    const { engine } = startIn("present");

    await expect(engine.play()).resolves.toBeUndefined();
    engine.pause();

    expect(read(engine.playback)).toEqual(INITIAL_PLAYBACK);
    expect(engine.audioTracks()).toEqual([]);
    await expect(engine.switchAudioTrack(1)).rejects.toThrow(
      "No video is open.",
    );
  });

  it("is shown only in an element", () => {
    const { engine } = startIn("present");

    expect(() => engine.showIn({})).toThrow(TypeError);
  });
});
