// What the engine that converts leaves behind: nothing that goes on working (ADR 0005).
import { expect, it, vi } from "vitest";
import { runningWorkers } from "./testing/running-workers.ts";
import { oldVideoFixture, videoFixture } from "./testing/video-files.ts";
import { never, startConvertingEngine } from "./testing/video-harness.ts";

it("ends the Workers of Conversion when it is closed", async () => {
  const { engine } = startConvertingEngine();
  await engine.open(await oldVideoFixture("clock-xvid-mp3.avi"), never());
  expect(await runningWorkers()).toEqual([
    "conversion-worker.ts",
    "filter-worker.ts",
    "filter-worker.ts",
  ]);

  engine.close();

  await vi.waitFor(async () => expect(await runningWorkers()).toEqual([]));
});

it("ends the Workers when the file cannot be opened", async () => {
  const { engine } = startConvertingEngine();

  const opening = engine.open(await videoFixture("not-a-video.mp4"), never());

  await expect(opening).rejects.toThrow();
  await vi.waitFor(async () => expect(await runningWorkers()).toEqual([]));
});
