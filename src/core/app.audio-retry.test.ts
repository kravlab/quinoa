// The Audio track of a video that stopped working, and Retry (PLAY-19, PLAY-24),
// through the app.
import { describe, expect, it } from "vitest";
import { AppHarness, settled } from "./testing/app-harness.ts";
import {
  AUDIO_FAILED,
  AUDIO_TRACKS,
  audioTrack,
  chooseAudio,
  currentAudioOf,
  followAudioFeedback,
  nextAudio,
  storedAudio,
  withAudio,
} from "./testing/audio-tracks.ts";
import { failureOf, PLAY_FAILED } from "./testing/broken-video.ts";
import { playbackOf } from "./testing/open-video.ts";

/** The app with a video that has several Audio tracks and broke 4 s in. */
async function withBrokenAudio(): Promise<AppHarness> {
  const harness = await withAudio();
  harness.app.commands.run({ id: "play.toggle" });
  harness.engine.advance(4000);
  harness.engine.fail(new Error("decode"));
  return harness;
}

describe("a choice while playback has failed (D8)", () => {
  it("is remembered and told at once, without the engine", async () => {
    const harness = await withBrokenAudio();
    const told = followAudioFeedback(harness);

    await chooseAudio(harness, 2);

    expect(currentAudioOf(harness)).toBe(2);
    expect(told).toEqual([2]);
    expect(harness.engine.switches).toEqual([]);
    expect(harness.notices).toEqual([]);
    const { video, settings } = await storedAudio(harness);
    expect(video?.audioTrack).toBe(2);
    expect(settings?.audioPreference).toEqual({ language: "ru", name: "Dub" });
  });
});

/** Runs Retry, which opens the same video, and waits as `open` does. */
async function retry(
  harness: AppHarness,
  audioTracks = AUDIO_TRACKS,
): Promise<void> {
  harness.nextOpen({ durationMs: 10_000, audioTracks });
  harness.app.commands.run({ id: "play.retry" });
  await settled();
}

/** The same, but the switch of the new engine goes on until the test ends it. */
async function retryWithHeldSwitch(harness: AppHarness): Promise<void> {
  harness.nextOpen("pending");
  harness.app.commands.run({ id: "play.retry" });
  await settled();
  harness.engine.holdSwitches();
  harness.engine.settleOpen({ durationMs: 10_000, audioTracks: AUDIO_TRACKS });
  await settled();
}

describe("a video whose engine the switch at opening has broken", () => {
  it("opens with the failure, and Retry goes by what was heard", async () => {
    const harness = new AppHarness();
    harness.nextOpen("pending");
    await harness.open("Episode 1.mp4");
    harness.engine.holdSwitches();
    harness.engine.settleOpen({
      durationMs: 10_000,
      audioTracks: [audioTrack(1), audioTrack(2, { isDefault: true })],
    });
    await settled();

    harness.engine.fail(new Error("no way back"));
    harness.engine.settleSwitch({ rejectsWith: new Error("no copy") });
    await settled();

    expect(failureOf(harness)).toEqual(PLAY_FAILED);
    expect(currentAudioOf(harness)).toBe(1);
    expect(harness.notices).toEqual([]);
  });
});

describe("the Audio track after a Retry", () => {
  it("is the chosen one, with all that Retry keeps (PLAY-24)", async () => {
    const harness = await withBrokenAudio();
    await chooseAudio(harness, 2);

    await retry(harness);

    expect(harness.engines).toHaveLength(2);
    expect(harness.engine.switches).toEqual([2]);
    expect(currentAudioOf(harness)).toBe(2);
    expect(failureOf(harness)).toBeNull();
    expect(playbackOf(harness)).toMatchObject({ timeMs: 4000, paused: true });
    // The commands drive the new engine now.
    await nextAudio(harness);
    expect(harness.engine.switches).toEqual([2, 4]);
    expect(currentAudioOf(harness)).toBe(4);
  });

  it("is the one heard before when none was chosen", async () => {
    // It opens with 2, but an engine plays 1 by itself.
    const audioTracks = [audioTrack(1), audioTrack(2, { isDefault: true })];
    const harness = await withAudio(audioTracks);
    harness.engine.fail(new Error("decode"));
    expect(currentAudioOf(harness)).toBe(2);

    await retry(harness, audioTracks);

    expect(harness.engine.switches).toEqual([2]);
    expect(currentAudioOf(harness)).toBe(2);
    harness.app.pageHidden();
    await settled();
    const { video } = await storedAudio(harness);
    expect(video).not.toHaveProperty("audioTrack");
  });

  it("is the one chosen last while the new engine switched", async () => {
    const harness = await withBrokenAudio();
    await chooseAudio(harness, 2);
    await retryWithHeldSwitch(harness);

    // Counts from the one that Retry is about to put in place.
    await nextAudio(harness);
    expect(currentAudioOf(harness)).toBe(4);
    harness.engine.settleSwitch();
    await settled();
    expect(failureOf(harness)).not.toBeNull();
    harness.engine.settleSwitch();
    await settled();

    expect(harness.engine.switches).toEqual([2, 4]);
    expect(currentAudioOf(harness)).toBe(4);
    expect(failureOf(harness)).toBeNull();
  });

  it("is not that of a switch which was under way when playback failed", async () => {
    const harness = await withAudio();
    harness.engine.holdSwitches();
    await chooseAudio(harness, 2);
    const told = followAudioFeedback(harness);
    harness.engine.fail(new Error("decode"));

    // Closing the broken engine resolves its switch.
    await retry(harness);

    expect(currentAudioOf(harness)).toBe(1);
    expect(told).toEqual([]);
    expect(await storedAudio(harness)).toEqual({});
  });

  it("takes away the Notice about an older switch when it is in place", async () => {
    const harness = await withAudio();
    harness.engine.refuseSwitch(new Error("no copy"));
    await chooseAudio(harness, 2);
    harness.engine.fail(new Error("decode"));
    await chooseAudio(harness, 2);
    expect(harness.notices).toEqual([AUDIO_FAILED]);

    await retry(harness);

    expect(currentAudioOf(harness)).toBe(2);
    expect(harness.notices).toEqual([]);
  });

  it("is what the new engine plays when its switch fails, with a Notice", async () => {
    const harness = await withBrokenAudio();
    await chooseAudio(harness, 2);
    const cause = new Error("no copy");

    await retryWithHeldSwitch(harness);
    harness.engine.settleSwitch({ rejectsWith: cause });
    await settled();

    expect(failureOf(harness)).toBeNull();
    expect(currentAudioOf(harness)).toBe(1);
    expect(harness.notices).toEqual([AUDIO_FAILED]);
    expect(harness.logger.entries.at(-1)).toEqual({
      ...AUDIO_FAILED,
      level: "error",
      cause,
    });
    // The choice was made, so that the next opening tries it again.
    const { video } = await storedAudio(harness);
    expect(video?.audioTrack).toBe(2);
  });

  it("gives no Notice when its switch has broken the new engine too", async () => {
    const harness = await withBrokenAudio();
    await chooseAudio(harness, 2);

    await retryWithHeldSwitch(harness);
    harness.engine.fail(new Error("no way back"));
    harness.engine.settleSwitch({ rejectsWith: new Error("no copy") });
    await settled();

    expect(failureOf(harness)).toEqual(PLAY_FAILED);
    expect(playbackOf(harness)).toMatchObject({ timeMs: 4000, paused: true });
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries.at(-1)).toMatchObject(AUDIO_FAILED);
  });
});
