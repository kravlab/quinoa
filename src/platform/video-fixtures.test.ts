// Which of the video fixtures Chrome opens, and how far it plays them (QA-5).
import { describe, expect, it } from "vitest";
import type { PickedFile } from "../core/file-access.ts";
import { read } from "../core/observable.ts";
import { LocalFile } from "./local-file.ts";
import { fixtureNames, videoFixture } from "./testing/video-files.ts";
import { never, reach, startEngine } from "./testing/video-harness.ts";

/** How opening `file` and playing it as far as it goes ends, in whole seconds. */
async function watch(file: PickedFile) {
  const { engine } = startEngine();
  try {
    await engine.open(file, never());
  } catch (cause) {
    return { opens: false, reason: (cause as { reason: unknown }).reason };
  }
  engine.play();
  // The end comes with a pause, an error with the one the engine makes.
  await reach(
    engine,
    ({ ended, paused, error }) => (ended && paused) || error !== null,
  );
  const { durationMs, ended } = read(engine.playback);
  return {
    opens: true,
    seconds: Math.round((durationMs ?? 0) / 1000),
    playsToEnd: ended,
  };
}

/** What becomes of every fixture, in a Chrome that has no decoder for HEVC. */
const outcomes: Record<string, Awaited<ReturnType<typeof watch>>> = {
  "ac3-audio.mkv": { opens: true, seconds: 4, playsToEnd: true },
  "h264-aac.mp4": { opens: true, seconds: 2, playsToEnd: true },
  "hevc-aac.mp4": { opens: false, reason: "unsupported" },
  "hevc.mp4": { opens: false, reason: "unsupported" },
  "not-a-video.mp4": { opens: false, reason: "unsupported" },
  "timecode.mp4": { opens: true, seconds: 5, playsToEnd: true },
  "truncated.mp4": { opens: true, seconds: 2, playsToEnd: false },
  "two-audio.mkv": { opens: true, seconds: 4, playsToEnd: true },
  "two-audio.mp4": { opens: true, seconds: 4, playsToEnd: true },
  "two-audio.webm": { opens: true, seconds: 4, playsToEnd: true },
  "vp9-opus.webm": { opens: true, seconds: 2, playsToEnd: true },
};

describe("the video fixtures in Chrome", () => {
  it("are all pinned here", () => {
    expect(Object.keys(outcomes)).toEqual(fixtureNames);
  });

  it.each(Object.entries(outcomes))("%s", async (name, outcome) => {
    await expect(watch(await videoFixture(name))).resolves.toEqual(outcome);
  });
});

// QA-28 with OPEN-5: in both cases canPlayType says the opposite of what happens.
describe("opening a video", () => {
  /** What Chrome expects of a file by its type. */
  const expected = ({ file }: LocalFile) =>
    document.createElement("video").canPlayType(file.type);

  it("succeeds with the metadata although canPlayType knows nothing", async () => {
    const { engine } = startEngine();
    const { file } = await videoFixture("h264-aac.mp4");
    const mov = new LocalFile(
      new File([file], "clip.mov", { type: "video/quicktime" }),
    );
    expect(expected(mov)).toBe("");
    expect(engine.canPlay()).toBe(true);

    await engine.open(mov, never());

    expect(read(engine.playback).durationMs).toBeGreaterThanOrEqual(2000);
  });

  it("fails without metadata although canPlayType is hopeful", async () => {
    const { engine } = startEngine();
    const file = await videoFixture("not-a-video.mp4");
    expect(expected(file)).toBe("maybe");

    await expect(engine.open(file, never())).rejects.toMatchObject({
      reason: "unsupported",
    });
  });
});
