// How the `<video>` engine treats a browser that does not start to play.
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { read } from "../core/observable.ts";
import { videoFixture } from "./testing/video-files.ts";
import {
  never,
  nextFrames,
  reach,
  startEngine,
} from "./testing/video-harness.ts";
import type { VideoElementEngine } from "./video-element-engine.ts";

/** Collects the unhandled rejections, which would otherwise fail the run. */
function collectRejections(): unknown[] {
  const reasons: unknown[] = [];
  /** Hides the event from the listener of Vitest, which was added without capture. */
  const collect = (event: PromiseRejectionEvent) => {
    event.stopImmediatePropagation();
    event.preventDefault();
    reasons.push(event.reason);
  };
  window.addEventListener("unhandledrejection", collect, { capture: true });
  onTestFinished(() =>
    window.removeEventListener("unhandledrejection", collect, {
      capture: true,
    }),
  );
  return reasons;
}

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
    const reasons = collectRejections();
    const { engine } = startEngine();
    await engine.open(await videoFixture("h264-aac.mp4"), never());

    // While it seeks, the element has no picture to start with, so it waits.
    engine.seekTo(1000);
    engine.play();
    interrupt(engine);
    await nextFrames(5);

    expect(reasons).toEqual([]);
    expect(read(engine.playback).paused).toBe(true);
  });

  it("reports a video that breaks before it starts only as its error", async () => {
    const reasons = collectRejections();
    const { engine } = startEngine();
    await engine.open(await videoFixture("truncated.mp4"), never());

    // Behind the place where the file was cut off.
    engine.seekTo(1900);
    engine.play();
    await reach(engine, ({ error }) => error !== null);
    await nextFrames(5);

    expect(reasons).toEqual([]);
  });

  it("lets a refusal of the browser reach the global handlers", async () => {
    const reasons = collectRejections();
    const { engine, container } = startEngine();
    engine.showIn(container);
    moveToSilentFrame(container.querySelector("video")!);
    await engine.open(await videoFixture("h264-aac.mp4"), never());

    engine.setMuted(false);
    engine.play();

    await vi.waitFor(() => expect(reasons).toHaveLength(1));
    expect(reasons[0]).toMatchObject({ name: "NotAllowedError" });
    expect(read(engine.playback)).toMatchObject({ paused: true, error: null });
  });
});
