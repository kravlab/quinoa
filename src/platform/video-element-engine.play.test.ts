// How the `<video>` engine treats a browser that does not start to play.
import { describe, expect, it, onTestFinished } from "vitest";
import { read } from "../core/observable.ts";
import { videoFixture } from "./testing/video-files.ts";
import {
  never,
  nextFrames,
  reach,
  startEngine,
} from "./testing/video-harness.ts";
import type { VideoElementEngine } from "./video-element-engine.ts";

/**
 * Puts `video` into a frame that may not play sound. The page of the test itself
 * may or may not, depending on what the browser takes for a user gesture.
 */
function moveToSilentFrame(video: HTMLVideoElement): void {
  const frame = document.createElement("iframe");
  frame.allow = "autoplay 'none'";
  document.body.append(frame);
  onTestFinished(() => frame.remove());
  frame.contentDocument!.body.append(video);
}

describe("VideoElementEngine.play()", () => {
  it.each<[string, (engine: VideoElementEngine) => void]>([
    ["paused", (engine) => engine.pause()],
    ["closed", (engine) => engine.close()],
  ])("is no failure when %s before it starts", async (_, interrupt) => {
    const { engine } = startEngine();
    await engine.open(await videoFixture("h264-aac.mp4"), never());

    // While it seeks, the element has no picture to start with, so it waits.
    engine.seekTo(1000);
    const playing = engine.play();
    interrupt(engine);

    await expect(playing).resolves.toBeUndefined();
    await nextFrames(5);
    expect(read(engine.playback).paused).toBe(true);
  });

  it("reports a video that breaks before it starts only as its error", async () => {
    const { engine } = startEngine();
    await engine.open(await videoFixture("truncated.mp4"), never());

    // Behind the place where the file was cut off.
    engine.seekTo(1900);
    const playing = engine.play();
    await reach(engine, ({ error }) => error !== null);

    await expect(playing).resolves.toBeUndefined();
  });

  it("rejects with the reason of a browser that refuses", async () => {
    const { engine, container } = startEngine();
    engine.showIn(container);
    moveToSilentFrame(container.querySelector("video")!);
    await engine.open(await videoFixture("h264-aac.mp4"), never());
    engine.setMuted(false);

    const playing = engine.play();

    await expect(playing).rejects.toMatchObject({ name: "NotAllowedError" });
    expect(read(engine.playback)).toMatchObject({ paused: true, error: null });
  });
});
