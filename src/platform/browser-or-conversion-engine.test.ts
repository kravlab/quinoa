// The engine of the app in Chrome as a PlayerEngine, for a file of either kind: one that
// the browser plays, and one that is converted (ADR 0005).
import {
  describeOneTrackContract,
  describePlayerEngineContract,
} from "../core/player-engine.contract.ts";
import { FakeConversionDecoder } from "../core/testing/fake-conversion-decoder.ts";
import {
  deletedVideo,
  makeUnchangeable,
  oldVideoFixture,
  videoFixture,
} from "./testing/video-files.ts";
import { startEngineWith } from "./testing/video-harness.ts";

/** What the contract needs of an engine on a device with this decoder. */
async function harnessWith(state: "absent" | "present") {
  const { engine, container } = startEngineWith(
    new FakeConversionDecoder({ state }),
  );
  return {
    engine,
    container,
    playableSize: { width: 160, height: 90 },
    unplayable: await videoFixture("not-a-video.mp4"),
    unreadable: await deletedVideo(),
    surfaceCount: () => container.querySelectorAll("video").length,
    /** Really waits. */
    letTimePass: (ms: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, ms)),
    // startEngineWith cleans up by itself.
    dispose: () => {},
  };
}

describePlayerEngineContract(
  "BrowserOrConversionEngine with a file of the browser",
  async () => {
    const twoAudio = await videoFixture("two-audio.mp4");
    return {
      ...(await harnessWith("absent")),
      playable: await videoFixture("h264-aac.mp4"),
      needsDecoder: await oldVideoFixture("clock-xvid-mp3.avi"),
      twoAudio,
      unplayableAudio: await videoFixture("ac3-audio.mkv"),
      breakSwitching: () => makeUnchangeable(twoAudio),
    };
  },
);

describeOneTrackContract(
  "BrowserOrConversionEngine with a converted file",
  async () => ({
    ...(await harnessWith("present")),
    playable: await oldVideoFixture("clock-xvid-mp3.avi"),
  }),
);
