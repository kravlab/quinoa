// The `<video>` engine as its tests use it.
import { onTestFinished, vi } from "vitest";
import { read } from "../../core/observable.ts";
import type { Playback, PlayerEngine } from "../../core/player-engine.ts";
import { VideoElementEngine } from "../video-element-engine.ts";

/** An engine without sound in a container of the page, both gone after the test. */
export function startEngine() {
  const engine = new VideoElementEngine();
  // Chrome lets a page play sound only after a user gesture, and a test has none.
  engine.setMuted(true);
  const container = document.createElement("div");
  document.body.append(container);
  onTestFinished(() => {
    engine.close();
    container.remove();
  });
  return { engine, container };
}

/**
 * `startEngine` with the surface in its container, as the app has it. WebKit
 * plays no element that is outside the page.
 */
export function startShownEngine() {
  const started = startEngine();
  started.engine.showIn(started.container);
  return started;
}

/** Waits until the Playback of `engine` meets `condition`. */
export async function reach(
  engine: PlayerEngine,
  condition: (playback: Playback) => boolean,
): Promise<void> {
  // Longer than the longest fixture plays, with room for a loaded machine.
  await vi.waitUntil(() => condition(read(engine.playback)), {
    timeout: 12_000,
  });
}

/** Lets the browser draw `count` frames. */
export async function nextFrames(count: number): Promise<void> {
  for (let drawn = 0; drawn < count; drawn += 1) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}

/** A signal for an opening that nobody cancels. */
export const never = () => new AbortController().signal;

/**
 * Puts `video` into a frame that may not play sound. The page of the test itself
 * may or may not, depending on what the browser takes for a user gesture.
 */
export function moveToSilentFrame(video: HTMLVideoElement): void {
  const frame = document.createElement("iframe");
  frame.allow = "autoplay 'none'";
  document.body.append(frame);
  onTestFinished(() => frame.remove());
  frame.contentDocument!.body.append(video);
}
