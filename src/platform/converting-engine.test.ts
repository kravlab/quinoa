// The engine that converts, in Chrome, on an old video (ADR 0005).
import { describeOneTrackContract } from "../core/player-engine.contract.ts";
import {
  deletedVideo,
  oldVideoFixture,
  videoFixture,
} from "./testing/video-files.ts";
import { startConvertingEngine } from "./testing/video-harness.ts";

/** Really waits. */
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

describeOneTrackContract("ConvertingEngine", async () => {
  const { engine, container } = startConvertingEngine();
  return {
    engine,
    container,
    playable: await oldVideoFixture("clock-xvid-mp3.avi"),
    playableSize: { width: 160, height: 90 },
    unplayable: await videoFixture("not-a-video.mp4"),
    unreadable: await deletedVideo(),
    surfaceCount: () => container.querySelectorAll("video").length,
    letTimePass: wait,
    // startConvertingEngine cleans up by itself.
    dispose: () => {},
  };
});
