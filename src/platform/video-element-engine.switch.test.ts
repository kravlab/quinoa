// How the `<video>` engine switches between the Audio tracks of real files, beyond
// the contract of every engine (ADR 0004).
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { read } from "../core/observable.ts";
import { ROUNDING_MS } from "../core/player-engine-harness.contract.ts";
import type { LocalFile } from "./local-file.ts";
import { heardTone } from "./testing/heard-tone.ts";
import {
  makeUnchangeable,
  twoAudioMp4,
  videoFixture,
  videoOnDisk,
} from "./testing/video-files.ts";
import {
  moveToSilentFrame,
  never,
  nextFrames,
  startShownEngine,
} from "./testing/video-harness.ts";

/** An engine that has opened `file`, and the element it plays it in. */
async function openShown(file: LocalFile) {
  const { engine, container } = startShownEngine();
  await engine.open(file, never());
  return { engine, video: container.querySelector("video")! };
}

/** Follows which object URLs were made since the call and not revoked again. */
function followUrls(): ReadonlySet<string> {
  const alive = new Set<string>();
  const { createObjectURL, revokeObjectURL } = URL;
  const creating = vi.spyOn(URL, "createObjectURL").mockImplementation((of) => {
    const url = createObjectURL.call(URL, of);
    alive.add(url);
    return url;
  });
  const revoking = vi
    .spyOn(URL, "revokeObjectURL")
    .mockImplementation((url) => {
      alive.delete(url);
      revokeObjectURL.call(URL, url);
    });
  onTestFinished(() => {
    creating.mockRestore();
    revoking.mockRestore();
  });
  return alive;
}

describe("a switch of VideoElementEngine", () => {
  it.each<[string, number, number]>([
    ["two-audio.mp4", 1, 440],
    ["two-audio.mkv", 2, 1760],
    ["two-audio.webm", 2, 1760],
  ])("lets another tone of %s be heard", async (name, number, tone) => {
    const { engine, video } = await openShown(await videoFixture(name));
    engine.seekTo(1500);

    await engine.switchAudioTrack(number);

    expect(read(engine.playback).timeMs).toBeCloseTo(1500, 0);
    await engine.play();
    expect(await heardTone(video)).toBe(tone);
  });

  // Chrome was measured to cut a position to whole microseconds. 510.1645 becomes
  // 510.164, which loses another one on the way back; 510.164 itself would lose its
  // only one at the first seek, and the switch would have nothing to round.
  it("is back at a position that the browser rounds", async () => {
    const { engine } = await openShown(await videoFixture("two-audio.mp4"));
    engine.seekTo(510.1645);
    const held = read(engine.playback);

    await engine.switchAudioTrack(1);

    const { timeMs } = read(engine.playback);
    expect(timeMs).toBeLessThan(held.timeMs);
    expect(timeMs).toBeGreaterThan(held.timeMs - ROUNDING_MS);
  });

  it("lets an Audio track be heard of an MP4 that is silent by itself", async () => {
    const file = await twoAudioMp4({ enabled: false });
    const { engine, video } = await openShown(file);
    expect(read(engine.currentAudioTrack)).toBeNull();

    await engine.switchAudioTrack(1);

    expect(read(engine.currentAudioTrack)).toBe(1);
    await engine.play();
    expect(await heardTone(video)).toBe(440);
  });

  it("goes back to the tone heard before when it fails", async () => {
    const file = await videoFixture("two-audio.mkv");
    const { engine, video } = await openShown(file);
    await engine.switchAudioTrack(2);
    makeUnchangeable(file);

    await expect(engine.switchAudioTrack(1)).rejects.toThrow();

    await engine.play();
    expect(await heardTone(video)).toBe(1760);
  });

  it("keeps the speed, the pitch, the volume and mute", async () => {
    const { engine, video } = await openShown(
      await videoFixture("two-audio.mp4"),
    );
    engine.setSpeed(1.5);
    engine.setVolume(0.25);

    const switching = engine.switchAudioTrack(1);
    engine.setSpeed(2);
    await switching;

    expect(video).toMatchObject({
      playbackRate: 2,
      preservesPitch: true,
      volume: 0.25,
      muted: true,
    });
  });

  it("keeps no object URL but the one that is played, and none once closed", async () => {
    const urls = followUrls();
    const file = await videoFixture("two-audio.mp4");
    const { engine, video } = await openShown(file);

    await engine.switchAudioTrack(1);
    expect([...urls]).toEqual([video.src]);

    void engine.switchAudioTrack(2);
    void engine.switchAudioTrack(1);
    await engine.switchAudioTrack(2);
    expect([...urls]).toEqual([video.src]);

    makeUnchangeable(file);
    await expect(engine.switchAudioTrack(1)).rejects.toThrow();
    expect([...urls]).toEqual([video.src]);

    const switching = engine.switchAudioTrack(1);
    engine.close();
    await switching;
    expect([...urls]).toEqual([]);
  });

  // Whatever the older switch is doing when the newer one takes over.
  it.each(["loadstart", "loadedmetadata", "seeked", "play", "playing"])(
    "gives way to a newer switch at the event %s",
    async (type) => {
      const { engine, video } = await openShown(
        await videoFixture("two-audio.mkv"),
      );
      engine.seekTo(1500);
      await engine.play();
      const heard: (number | null)[] = [];
      onTestFinished(
        engine.currentAudioTrack.subscribe((number) => heard.push(number)),
      );
      const urls = followUrls();

      const older = engine.switchAudioTrack(2);
      await new Promise((resolve) =>
        video.addEventListener(type, resolve, { once: true }),
      );
      await Promise.all([older, engine.switchAudioTrack(1)]);

      // With "playing" the older one may have ended first.
      expect(heard.at(-1)).toBe(1);
      expect([...urls]).toEqual([video.src]);
      const { timeMs, paused, error } = read(engine.playback);
      expect({ paused, error }).toEqual({ paused: false, error: null });
      expect(timeMs).toBeGreaterThanOrEqual(1500);
      expect(timeMs).toBeLessThan(3000);
      expect(await heardTone(video)).toBe(440);
    },
  );

  it("is in place, paused, when the browser refuses to play on", async () => {
    const { engine, video } = await openShown(
      await videoFixture("two-audio.mp4"),
    );
    moveToSilentFrame(video);
    await engine.play();

    const switching = engine.switchAudioTrack(1);
    // Only a muted video may play there.
    engine.setMuted(false);
    await switching;

    expect(read(engine.currentAudioTrack)).toBe(1);
    expect(read(engine.playback)).toMatchObject({ paused: true, error: null });
  });

  it("tells whoever has it play meanwhile that the browser refuses", async () => {
    const { engine, video } = await openShown(
      await videoFixture("two-audio.mp4"),
    );
    moveToSilentFrame(video);
    engine.setMuted(false);

    const switching = engine.switchAudioTrack(1);
    const playing = engine.play();

    await expect(playing).rejects.toMatchObject({ name: "NotAllowedError" });
    await switching;
    expect(read(engine.playback).paused).toBe(true);
  });

  it("starts a video that was still to start before it", async () => {
    const { engine } = await openShown(await videoFixture("two-audio.mp4"));
    // While it seeks, the element has no picture to start with, so it waits.
    engine.seekTo(1000);
    const playing = engine.play();

    void engine.switchAudioTrack(1);
    await playing;

    // Not before the end of the switch, when it really plays.
    expect(read(engine.currentAudioTrack)).toBe(1);
    expect(read(engine.playback).paused).toBe(false);
  });

  it("reports the failure when also the way back fails", async () => {
    const { file, remove } = await videoOnDisk("two-audio.mp4");
    const { engine } = await openShown(file);
    engine.seekTo(1500);
    await engine.play();
    const urls = followUrls();
    await remove();

    const switching = engine.switchAudioTrack(1);
    const { timeMs, durationMs, pictureSize } = read(engine.playback);
    await expect(switching).rejects.toMatchObject({ reason: "unreadable" });

    const failed = read(engine.playback);
    expect(failed).toEqual({
      ...{ timeMs, durationMs, pictureSize },
      ...{ paused: true, ended: false },
      error: { cause: expect.any(Error) as Error },
    });
    expect([...urls]).toEqual([]);
    // As after any error of playback.
    await engine.play();
    await expect(engine.switchAudioTrack(1)).rejects.toThrow(
      "Playback has failed.",
    );
    await nextFrames(3);
    expect(read(engine.playback)).toEqual(failed);
  });

  it("is refused after an error of playback", async () => {
    const { engine, video } = await openShown(
      await videoFixture("two-audio.mp4"),
    );
    // No fixture with two Audio tracks breaks, so the element is made to say so.
    Object.defineProperty(video, "error", { value: { code: 3 } });
    video.dispatchEvent(new Event("error"));

    await expect(engine.switchAudioTrack(1)).rejects.toThrow(
      "Playback has failed.",
    );
  });
});
