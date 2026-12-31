// The `<video>` engine in Chrome, on real files. What a browser answers for each
// format is in files of its own, which WebKit runs too (QA-6).
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { read } from "../core/observable.ts";
import { describePlayerEngineContract } from "../core/player-engine.contract.ts";
import type { PlayerEngine } from "../core/player-engine.ts";
import { FakePickedFile } from "../core/testing/fake-picked-file.ts";
import {
  deletedVideo,
  endlessVideo,
  makeUnchangeable,
  videoFixture,
} from "./testing/video-files.ts";
import {
  never,
  nextFrames,
  reach,
  startEngine,
} from "./testing/video-harness.ts";

/** Really waits. */
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

describePlayerEngineContract("VideoElementEngine", async () => {
  const { engine, container } = startEngine();
  const twoAudio = await videoFixture("two-audio.mp4");
  return {
    engine,
    container,
    playable: await videoFixture("h264-aac.mp4"),
    playableSize: { width: 160, height: 90 },
    unplayable: await videoFixture("not-a-video.mp4"),
    unreadable: await deletedVideo(),
    twoAudio,
    unplayableAudio: await videoFixture("ac3-audio.mkv"),
    breakSwitching: () => makeUnchangeable(twoAudio),
    surfaceCount: () => container.querySelectorAll("video").length,
    letTimePass: wait,
    // startEngine cleans up by itself.
    dispose: () => {},
  };
});

/** The surface of an engine that is shown in `container`. */
const surfaceIn = (container: HTMLElement) =>
  container.querySelector("video") as HTMLVideoElement;

/** Gives how many times the Playback of `engine` was reported since the call. */
function countReports(engine: PlayerEngine): () => number {
  // subscribe reports once by itself, at once.
  let count = -1;
  onTestFinished(engine.playback.subscribe(() => (count += 1)));
  return () => count;
}

/** Whether an object URL still leads to its file. */
const isAlive = (url: string) =>
  fetch(url).then(
    () => true,
    () => false,
  );

describe("the Playback of VideoElementEngine", () => {
  it("ends paused where it was when the engine is closed", async () => {
    const { engine } = startEngine();
    await engine.open(await videoFixture("h264-aac.mp4"), never());
    engine.play();
    await reach(engine, ({ timeMs }) => timeMs > 200);
    const { durationMs } = read(engine.playback);

    engine.close();

    const closed = read(engine.playback);
    expect(closed).toMatchObject({ durationMs, paused: true, error: null });
    expect(closed.timeMs).toBeGreaterThan(200);
    const reports = countReports(engine);
    await nextFrames(5);
    expect(reports()).toBe(0);
  });

  it("is reported on every frame while playing and not while paused", async () => {
    const { engine } = startEngine();
    await engine.open(await videoFixture("h264-aac.mp4"), never());
    engine.play();
    await reach(engine, ({ timeMs }) => timeMs > 0);

    const playing = countReports(engine);
    await nextFrames(20);
    expect(playing()).toBeGreaterThanOrEqual(20);

    engine.pause();
    await reach(engine, (playback) => playback.paused);
    // A frame may report the pause before the event of the pause does.
    await nextFrames(3);
    const paused = countReports(engine);
    await nextFrames(10);
    expect(paused()).toBe(0);
  });

  // PLAY-18, STORE-11: a hidden tab gets no animation frames while its sound
  // goes on, and the time that is saved has to go on with it.
  it("is reported while playing also without animation frames", async () => {
    const { engine } = startEngine();
    await engine.open(await videoFixture("h264-aac.mp4"), never());
    // As in a hidden tab: a frame is asked for and never comes.
    const frames = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
    onTestFinished(() => frames.mockRestore());

    engine.play();

    // At the end the pause would report the time as well.
    await reach(engine, ({ timeMs, paused }) => !paused && timeMs > 200);
  });

  it("is reported when the speed changes while paused", async () => {
    const { engine } = startEngine();
    await engine.open(await videoFixture("h264-aac.mp4"), never());
    const reports = countReports(engine);

    engine.setSpeed(1.5);

    await vi.waitUntil(() => reports() > 0);
  });

  // Events and frames that were due before a move must not undo its report.
  it.each(["paused", "playing"])(
    "never goes back to an older time after two quick moves while %s",
    async (state) => {
      const { engine, container } = startEngine();
      engine.showIn(container);
      await engine.open(await videoFixture("h264-aac.mp4"), never());
      if (state === "playing") {
        await engine.play();
        await reach(engine, ({ timeMs }) => timeMs > 100);
      }
      const seeked = new Promise((resolve) =>
        surfaceIn(container).addEventListener("seeked", resolve, {
          once: true,
        }),
      );
      engine.seekTo(1000);
      engine.seekTo(1500);
      const times: number[] = [];
      onTestFinished(
        engine.playback.subscribe(({ timeMs }) => times.push(timeMs)),
      );

      await seeked;
      await nextFrames(5);

      expect(Math.min(...times)).toBeGreaterThanOrEqual(1400);
    },
  );

  // Chrome can be late with `ended` after a move to the end, and tells no one then.
  it("has ended at its duration even if the element does not say so", async () => {
    const { engine, container } = startEngine();
    engine.showIn(container);
    await engine.open(await videoFixture("h264-aac.mp4"), never());
    const video = surfaceIn(container);
    Object.defineProperty(video, "ended", { value: false });

    engine.seekTo(read(engine.playback).durationMs ?? 0);
    await new Promise((resolve) => video.addEventListener("seeked", resolve));

    expect(read(engine.playback).ended).toBe(true);
  });

  // Loading a file sets the speed of the element back.
  it("moves at a speed that was set before the video was opened", async () => {
    const { engine, container } = startEngine();
    engine.showIn(container);
    engine.setSpeed(2);

    await engine.open(await videoFixture("h264-aac.mp4"), never());

    expect(surfaceIn(container).playbackRate).toBe(2);
  });

  // PLAY-4: the browser does this by itself, so this pins that nothing turns it off.
  it("keeps the pitch of the sound at another speed", async () => {
    const { engine, container } = startEngine();
    engine.showIn(container);
    await engine.open(await videoFixture("h264-aac.mp4"), never());

    engine.setSpeed(1.5);

    expect(surfaceIn(container).preservesPitch).toBe(true);
  });

  // The time is reported on every frame: a subscriber compares by identity.
  it("keeps the same size of the picture while it does not change", async () => {
    const { engine } = startEngine();
    await engine.open(await videoFixture("h264-aac.mp4"), never());
    const { pictureSize } = read(engine.playback);
    engine.play();

    await reach(engine, ({ timeMs }) => timeMs > 200);

    expect(read(engine.playback).pictureSize).toBe(pictureSize);
  });

  // The element also reports before `open`, as when the speed is set.
  it("has no size of a picture while there is no video", async () => {
    const { engine } = startEngine();
    const reports = countReports(engine);

    engine.setSpeed(1.5);
    await vi.waitUntil(() => reports() > 0);

    expect(read(engine.playback).pictureSize).toBeNull();
  });

  // No fixture changes its size, so the element is made to say that it did.
  it("is reported when the size of the picture changes", async () => {
    const { engine, container } = startEngine();
    engine.showIn(container);
    await engine.open(await videoFixture("h264-aac.mp4"), never());
    const video = surfaceIn(container);
    Object.defineProperty(video, "videoWidth", { value: 320 });
    Object.defineProperty(video, "videoHeight", { value: 240 });

    video.dispatchEvent(new Event("resize"));

    expect(read(engine.playback).pictureSize).toEqual({
      width: 320,
      height: 240,
    });
  });

  it("has no duration while the browser knows none", async () => {
    const { engine } = startEngine();

    await engine.open(await endlessVideo(), never());

    expect(read(engine.playback).durationMs).toBeNull();
  });
});

describe("the file of VideoElementEngine", () => {
  it("is not waited for any more once the engine is closed", async () => {
    const { engine } = startEngine();

    const opening = engine.open(await videoFixture("h264-aac.mp4"), never());
    engine.close();

    await expect(opening).rejects.toMatchObject({ name: "AbortError" });
  });

  it("has to come from a FileAccess of platform", async () => {
    const { engine } = startEngine();

    const opening = engine.open(new FakePickedFile("a.mp4"), never());

    await expect(opening).rejects.toThrow(
      new TypeError("The <video> engine plays only a LocalFile."),
    );
  });

  it("is let go when the engine is closed", async () => {
    const { engine, container } = startEngine();
    engine.showIn(container);
    await engine.open(await videoFixture("h264-aac.mp4"), never());
    const { src } = surfaceIn(container);
    expect(await isAlive(src)).toBe(true);

    engine.close();

    expect(await isAlive(src)).toBe(false);
  });

  it("is let go when opening fails", async () => {
    const { engine, container } = startEngine();
    engine.showIn(container);
    const file = await videoFixture("not-a-video.mp4");

    const opening = engine.open(file, never());
    const { src } = surfaceIn(container);
    await expect(opening).rejects.toThrow();

    expect(src).toMatch(/^blob:/);
    expect(await isAlive(src)).toBe(false);
  });

  it("is let go when opening is given up", async () => {
    const { engine, container } = startEngine();
    engine.showIn(container);
    const controller = new AbortController();
    const file = await videoFixture("h264-aac.mp4");

    const opening = engine.open(file, controller.signal);
    const { src } = surfaceIn(container);
    controller.abort();
    await expect(opening).rejects.toThrow();

    expect(src).toMatch(/^blob:/);
    expect(await isAlive(src)).toBe(false);
  });
});
