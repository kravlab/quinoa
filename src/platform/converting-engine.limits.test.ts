// How much the engine that converts keeps of a long file around the position (PLAY-29).
import { expect, it, vi } from "vitest";
import { bufferedEnd } from "./testing/media-buffers.ts";
import { repeatedClock } from "./testing/repeated-avi.ts";
import { openConverted, reach } from "./testing/video-harness.ts";

/** A file of so many minutes, in seconds. */
const minutes = (count: number) =>
  repeatedClock({ times: (count * 60) / 8, hasIndex: true });

/**
 * Seconds of a step of the conversion, by which it may pass the limit: 64 KB of the file,
 * which are much less in a film, as its pictures are not of one colour.
 */
const ONE_STEP = 15;

it("converts no more than 30 s ahead while playback stands still", async () => {
  const { engine, video } = await openConverted(await minutes(10));
  engine.seekTo(100_000);

  await vi.waitUntil(() => bufferedEnd(video) > 130, { timeout: 10_000 });
  await new Promise((resolve) => setTimeout(resolve, 1000));

  expect(bufferedEnd(video)).toBeLessThan(130 + ONE_STEP);
});

it("never keeps much more than 30 s behind the position", async () => {
  const { engine, video } = await openConverted(await minutes(10));
  let most = 0;
  let least = Infinity;
  video.addEventListener("timeupdate", () => {
    if (video.currentTime < 40 || video.buffered.length === 0) return;
    const behind = video.currentTime - video.buffered.start(0);
    most = Math.max(most, behind);
    least = Math.min(least, behind);
  });

  engine.setSpeed(16);
  await engine.play();
  await reach(engine, ({ timeMs }) => timeMs > 80_000);

  // An event comes every quarter of a second, and the browser takes a moment.
  expect(most).toBeLessThan(30 + 16);
  expect(least).toBeGreaterThan(9);
});
