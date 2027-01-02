// A video that the browser plays without its sound, which the decoder of old
// video formats gives it (ADR 0005), through the app.
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { actionsOf } from "./code-actions.ts";
import type { Report } from "./codes.ts";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import {
  audioTrack,
  currentAudioOf,
  openWithAudio,
} from "./testing/audio-tracks.ts";
import { FakeConversionDecoder } from "./testing/fake-conversion-decoder.ts";
import { FakePlayerEngine } from "./testing/fake-player-engine.ts";
import { playbackOf, playbackSessionOf } from "./testing/open-video.ts";
import { srtFile } from "./testing/srt-file.ts";

/** Sound that the browser cannot decode. */
const UNPLAYABLE = [audioTrack(1, { codec: "AC-3", playable: false })];

/** What is said about `Episode 1.mp4` with that sound. */
const SOUND_NEEDS_DECODER: Report = {
  code: "play.sound-needs-decoder",
  params: { file: "Episode 1.mp4" },
};

/** The app on a device without the decoder. */
const withoutDecoder = () =>
  new AppHarness({ conversionDecoder: new FakeConversionDecoder() });

describe("a video whose sound needs the decoder", () => {
  it("opens and says so, with the way to get it", async () => {
    const harness = withoutDecoder();

    await openWithAudio(harness, UNPLAYABLE);

    expect(harness.playbackSession?.fileName).toBe("Episode 1.mp4");
    expect(harness.notices).toEqual([SOUND_NEEDS_DECODER]);
    expect(actionsOf(SOUND_NEEDS_DECODER)).toEqual([
      { id: "app.download-decoder" },
    ]);
  });

  it("says so also while the decoder is still downloading", async () => {
    const harness = new AppHarness({
      conversionDecoder: new FakeConversionDecoder({ state: "downloading" }),
    });

    await openWithAudio(harness, UNPLAYABLE);

    expect(harness.notices).toEqual([SOUND_NEEDS_DECODER]);
  });

  it.each([
    { why: "the decoder is there", state: "present", tracks: UNPLAYABLE },
    { why: "nothing can convert", state: "unavailable", tracks: UNPLAYABLE },
    {
      why: "one Audio track can be played",
      state: "absent",
      tracks: [...UNPLAYABLE, audioTrack(2)],
    },
    { why: "the video has no sound", state: "absent", tracks: [] },
  ] as const)("says nothing when $why", async ({ state, tracks }) => {
    const harness = new AppHarness({
      conversionDecoder: new FakeConversionDecoder({ state }),
    });

    await openWithAudio(harness, tracks);

    expect(harness.notices).toEqual([]);
  });

  it("takes that back when another video takes its place (ERR-6)", async () => {
    const harness = withoutDecoder();
    await openWithAudio(harness, UNPLAYABLE);

    await harness.open("Episode 2.mp4");

    expect(harness.notices).toEqual([]);
  });
});

/** The same video as an engine with the decoder opens it. */
const DECODED = {
  durationMs: 10_000,
  audioTracks: [audioTrack(1, { codec: "AC-3" })],
};

/** The app with that video and its SRT file open, 4 s in, and not as it began. */
async function withSoundlessVideo(): Promise<AppHarness> {
  const harness = withoutDecoder();
  harness.nextOpen({ durationMs: 10_000, audioTracks: UNPLAYABLE });
  await harness.open("Episode 1.mp4", srtFile("Episode 1.srt"));
  const { commands } = harness.app;
  commands.run({ id: "play.set-speed", args: { speed: 1.5 } });
  commands.run({ id: "play.set-volume", args: { volume: 0.5 } });
  commands.run({ id: "play.toggle-mute" });
  commands.run({ id: "play.seek-to", args: { ms: 4000 } });
  return harness;
}

/** Has the decoder downloaded and waits as `open` does. */
async function download(harness: AppHarness): Promise<void> {
  harness.app.commands.run({ id: "app.download-decoder" });
  await settled();
}

describe("the decoder arriving for a video without its sound", () => {
  it.each([
    { state: "playing", paused: false },
    { state: "paused", paused: true },
  ])(
    "opens it again in place with a new engine, $state as before",
    async ({ paused }) => {
      const harness = await withSoundlessVideo();
      if (!paused) harness.app.commands.run({ id: "play.toggle" });
      const session = playbackSessionOf(harness);
      const track = harness.track1;
      const first = harness.engine;
      harness.nextOpen(DECODED);

      await download(harness);

      expect(harness.engine).not.toBe(first);
      expect(harness.engine.file).toBe(first.file);
      expect(first.closed).toBe(true);
      expect(harness.engine).toMatchObject({
        closed: false,
        speed: 1.5,
        volume: 0.5,
        muted: true,
      });
      expect(harness.playbackSession).toBe(session);
      expect(harness.track1).toBe(track);
      expect(playbackOf(harness)).toMatchObject({ timeMs: 4000, paused });
      expect(read(session.audioTracks)).toEqual(DECODED.audioTracks);
      expect(currentAudioOf(harness)).toBe(1);
      expect(harness.notices).toEqual([]);
    },
  );

  it("goes on with the video as it was when it cannot be opened again", async () => {
    const harness = await withSoundlessVideo();
    harness.app.commands.run({ id: "play.toggle" });
    const first = harness.engine;
    harness.nextOpen({ reason: "unreadable" });

    await download(harness);

    expect(first.closed).toBe(false);
    expect(harness.engine.closed).toBe(true);
    expect(playbackOf(harness)).toMatchObject({ timeMs: 4000, paused: false });
    expect(read(playbackSessionOf(harness).failure)).toBeNull();
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries.at(-1)).toMatchObject({
      code: "play.failed",
      cause: { reason: "unreadable" },
    });
  });

  it("leaves a video that has failed to Retry", async () => {
    const harness = await withSoundlessVideo();
    harness.engine.fail(new Error("decode"));

    await download(harness);

    expect(harness.engines).toHaveLength(1);
    expect(read(playbackSessionOf(harness).failure)).not.toBeNull();
  });

  it("only logs a browser that refuses to play the video on", async () => {
    const harness = await withSoundlessVideo();
    harness.app.commands.run({ id: "play.toggle" });
    harness.nextOpen("pending");
    await download(harness);
    const cause = new Error("no gesture");
    harness.engine.refusePlay(cause);

    harness.engine.settleOpen(DECODED);
    await settled();

    expect(playbackOf(harness).paused).toBe(true);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries.at(-1)).toMatchObject({
      code: "app.unexpected-error",
      cause,
    });
  });

  it("takes a reopening that fails by a bug for an unexpected error", async () => {
    const harness = await withSoundlessVideo();
    const open = vi.spyOn(FakePlayerEngine.prototype, "open");
    onTestFinished(() => open.mockRestore());
    open.mockRejectedValueOnce(new Error("bug"));

    await download(harness);

    expect(harness.notices).toEqual([
      { code: "app.unexpected-error", params: {} },
    ]);
  });

  it("opens it again also when the pick wanted at the same time fails", async () => {
    const harness = await withSoundlessVideo();
    harness.nextOpen({ reason: "needs-decoder" });
    await harness.open("Holiday.avi");
    harness.nextOpen(DECODED);
    harness.nextOpen({ reason: "unsupported" });

    harness.app.commands.run({ id: "app.download-decoder-and-open" });
    await settled();

    expect(harness.playbackSession?.fileName).toBe("Episode 1.mp4");
    expect(currentAudioOf(harness)).toBe(1);
    expect(harness.notices).toEqual([
      {
        code: "open.video-cannot-open",
        params: { file: "Holiday.avi", reason: "unsupported" },
      },
    ]);
  });
});
