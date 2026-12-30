// How the `<video>` engine tells what goes wrong. A file of its own because QA-6
// has WebKit run it as well.
import { describe, expect, it } from "vitest";
import { read } from "../core/observable.ts";
import { VideoOpenError } from "../core/player-engine.ts";
import { inThisBrowser } from "./testing/per-browser.ts";
import {
  damagedVideo,
  deletedVideo,
  soundOnlyVideo,
  videoFixture,
} from "./testing/video-files.ts";
import {
  never,
  nextFrames,
  reach,
  startEngine,
  startShownEngine,
} from "./testing/video-harness.ts";
import { UnreadableFile } from "./unreadable-file.ts";

describe("errors of VideoElementEngine", () => {
  // The browser would play the sound of this file all the same (OPEN-17).
  it("does not open a video without a picture it can show", async () => {
    const { engine } = startEngine();

    const opening = engine.open(await soundOnlyVideo(), never());

    const error: unknown = await opening.catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(VideoOpenError);
    expect(error).toMatchObject({ reason: "unsupported" });
  });

  // Whether a picture can be shown is up to the codecs. Chrome here has none for
  // HEVC and plays only the sound (OPEN-17). WebKit decodes it with the GStreamer
  // plugins of the system, which `playwright install --with-deps webkit` installs.
  it("opens an HEVC video only in a browser that can show it", async () => {
    const { engine } = startEngine();

    const opening = engine.open(await videoFixture("hevc-aac.mp4"), never());

    const outcome = await opening.then(
      () => "opens",
      (cause: VideoOpenError) => cause.reason,
    );
    expect(outcome).toBe(
      inThisBrowser({ chromium: "unsupported", webkit: "opens" }),
    );
  });

  it.each([
    ["not a video", () => videoFixture("not-a-video.mp4"), "unsupported"],
    ["deleted", deletedVideo, "unreadable"],
  ])(
    "keeps the browser's error for a file that is %s",
    async (_, load, why) => {
      const { engine } = startEngine();

      const opening = engine.open(await load(), never());

      const error = await opening.catch((cause: Error) => cause);
      expect(error).toMatchObject({ reason: why });
      expect(error?.cause).toBeInstanceOf(MediaError);
      expect(error?.cause).toMatchObject({
        code: MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED,
      });
    },
  );

  // Many of them, because WebKit reads a deleted file as an empty one only now and
  // then, and it then looked like a wrong format.
  it("tells every time that a deleted file cannot be read", async () => {
    const { engine } = startEngine();
    const reasons: unknown[] = [];

    for (let file = 0; file < 20; file++) {
      await engine
        .open(await deletedVideo(), never())
        .catch((cause: VideoOpenError) => reasons.push(cause.reason));
    }

    expect(reasons).toEqual(Array(20).fill("unreadable"));
  });

  // Such a file has no File the element could load (OPEN-7).
  it("tells that a file without content cannot be read", async () => {
    const { engine } = startEngine();
    const cause = new DOMException("The file is gone.", "NotFoundError");

    const opening = engine.open(new UnreadableFile("gone.mp4", cause), never());

    const error = await opening.catch((cause: Error) => cause);
    expect(error).toBeInstanceOf(VideoOpenError);
    expect(error).toMatchObject({ reason: "unreadable" });
    expect(error?.cause).toBe(cause);
  });

  it("does not open such a file with a signal that has already fired", async () => {
    const { engine } = startEngine();
    const reason = { because: "another file" };
    const file = new UnreadableFile("gone.mp4", new Error("gone"));

    const opening = engine.open(file, AbortSignal.abort(reason));

    await expect(opening).rejects.toBe(reason);
  });

  it("stops with an error when the video turns out broken", async () => {
    const { engine } = startShownEngine();
    await engine.open(await damagedVideo(), never());

    engine.play();

    await reach(engine, (playback) => playback.error !== null);
    const { error, paused, ended, timeMs, durationMs } = read(engine.playback);
    expect(error?.cause).toBeInstanceOf(MediaError);
    expect({ paused, ended }).toEqual({ paused: true, ended: false });
    // It played up to the damage and stays there (PLAY-19).
    expect(timeMs).toBeGreaterThan(500);
    expect(timeMs).toBeLessThan(durationMs ?? 0);
  });

  // Whether a file that breaks off is broken or only short is up to the browser:
  // GStreamer in WebKit takes the cut for the end, so no error is told there.
  it("reports a cut-off file only where the browser takes it for broken", async () => {
    const { engine } = startShownEngine();
    await engine.open(await videoFixture("truncated.mp4"), never());

    engine.play();

    await reach(
      engine,
      ({ ended, paused, error }) => (ended && paused) || error !== null,
    );
    const { error, ended } = read(engine.playback);
    expect({ failed: error !== null, ended }).toEqual(
      inThisBrowser({
        chromium: { failed: true, ended: false },
        webkit: { failed: false, ended: true },
      }),
    );
  });

  // The element would claim to play again, without moving.
  it("stays paused after an error when told to play", async () => {
    const { engine } = startShownEngine();
    await engine.open(await damagedVideo(), never());
    engine.play();
    await reach(engine, ({ error }) => error !== null);
    // The event of the pause may still come after the error.
    await nextFrames(3);
    const failed = read(engine.playback);
    let claimed = false;
    engine.playback.subscribe(({ paused }) => (claimed ||= !paused));

    engine.play();
    await nextFrames(3);

    expect(claimed).toBe(false);
    expect(read(engine.playback)).toEqual(failed);
  });
});
