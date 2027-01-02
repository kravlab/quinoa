// What the engine that converts does when the browser has no room for more, or takes
// something out by itself (PLAY-29).
import { expect, it, vi } from "vitest";
import {
  bufferedEnd,
  collectBuffers,
  makeFullAt,
} from "./testing/media-buffers.ts";
import { repeatedClock } from "./testing/repeated-avi.ts";
import { repeatedTransportStream } from "./testing/repeated-clip.ts";
import { colourAfter } from "./testing/shown-colour.ts";
import { openConverted, reach } from "./testing/video-harness.ts";

it("shows again what the browser has taken out by itself", async () => {
  const buffers = collectBuffers();
  const { engine, video } = await openConverted(
    await repeatedClock({ times: 20, hasIndex: true }),
  );
  await vi.waitUntil(() => bufferedEnd(video) > 21, { timeout: 10_000 });
  await colourAfter(video, () => engine.seekTo(20_500));
  await vi.waitUntil(() => buffers.every(({ updating }) => !updating));

  // As Chrome does to make room, without a word to the page.
  for (const buffer of buffers) buffer.remove(0, 15);
  await vi.waitUntil(() => buffers.every(({ updating }) => !updating));

  expect(await colourAfter(video, () => engine.seekTo(1500))).toBe("lime");
});

it("plays on when the buffer is full", async () => {
  const wasFull = makeFullAt(10);
  const { engine } = await openConverted(
    await repeatedClock({ times: 20, hasIndex: true }),
  );

  engine.setSpeed(8);
  await engine.play();
  await reach(engine, ({ timeMs }) => timeMs > 30_000);

  expect(wasFull()).toBeGreaterThan(0);
});

it("plays on when the full buffer holds only a few keyframes", async () => {
  // Keyframes are at 0, 1, 2.5 and 3.5 s, and so on.
  const wasFull = makeFullAt(2.6);
  const { engine } = await openConverted(
    await repeatedTransportStream("h264-aac.ts", { times: 10, every: 2.5 }),
  );

  await engine.play();
  await reach(engine, ({ timeMs }) => timeMs > 5000);

  expect(wasFull()).toBeGreaterThan(0);
});
