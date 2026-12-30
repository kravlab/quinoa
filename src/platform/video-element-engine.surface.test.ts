// Where and how the `<video>` engine shows its picture (ARCH-10).
import { describe, expect, it } from "vitest";
import { read } from "../core/observable.ts";
import { videoFixture } from "./testing/video-files.ts";
import { never, reach, startEngine } from "./testing/video-harness.ts";

describe("the surface of VideoElementEngine", () => {
  it("fills its container", () => {
    const { engine, container } = startEngine();
    container.style.width = "320px";
    container.style.height = "200px";

    engine.showIn(container);

    const { width, height } = container
      .querySelector("video")!
      .getBoundingClientRect();
    expect({ width, height }).toEqual({ width: 320, height: 200 });
    // Nothing next to the picture either, which would make the container scroll.
    expect(container.scrollHeight).toBe(200);
  });

  it("moves to another container without stopping the video", async () => {
    const { engine, container } = startEngine();
    const { container: other } = startEngine();
    await engine.open(await videoFixture("timecode.mp4"), never());
    engine.showIn(container);
    engine.play();
    await reach(engine, (playback) => playback.timeMs > 200);
    const { timeMs } = read(engine.playback);

    engine.showIn(other);

    expect(container.childElementCount).toBe(0);
    expect(other.querySelectorAll("video")).toHaveLength(1);
    await reach(engine, (playback) => playback.timeMs > timeMs + 200);
    expect(read(engine.playback).paused).toBe(false);
  });

  it("goes only into an element", () => {
    const { engine } = startEngine();

    expect(() => engine.showIn({})).toThrow(
      new TypeError("The <video> engine is shown only in an HTMLElement."),
    );
  });
});
