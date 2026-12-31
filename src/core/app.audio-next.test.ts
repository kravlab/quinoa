// Going from one Audio track to the next, through the app.
import { describe, expect, it } from "vitest";
import { AppHarness, settled } from "./testing/app-harness.ts";
import {
  audioTrack,
  currentAudioOf,
  followAudioFeedback,
  nextAudio,
  storedAudio,
  withAudio,
} from "./testing/audio-tracks.ts";

describe("play.next-audio-track", () => {
  it("goes through those that can be played and starts again", async () => {
    const harness = await withAudio();
    const told = followAudioFeedback(harness);

    await nextAudio(harness);
    await nextAudio(harness);
    await nextAudio(harness);

    // 3 cannot be played.
    expect(told).toEqual([2, 4, 1]);
    expect(currentAudioOf(harness)).toBe(1);
    expect((await storedAudio(harness)).video?.audioTrack).toBe(1);
  });

  it("moves two on when pressed twice during a switch", async () => {
    const harness = await withAudio();
    harness.engine.holdSwitches();

    await nextAudio(harness);
    await nextAudio(harness);
    harness.engine.settleSwitch();
    await settled();

    expect(harness.engine.switches).toEqual([2, 4]);
    expect(currentAudioOf(harness)).toBe(4);
  });

  it("begins with the first that can be played when none is heard", async () => {
    const harness = new AppHarness();
    harness.nextOpen("pending");
    await harness.open("Episode 1.mp4");
    harness.engine.holdSwitches();
    // As an MP4 without an enabled Audio track that then cannot be changed.
    harness.engine.settleOpen({
      durationMs: 10_000,
      audioTracks: [
        audioTrack(1, { playable: false }),
        audioTrack(2),
        audioTrack(3, { isDefault: true }),
      ],
      heardFirst: null,
    });
    await settled();
    harness.engine.settleSwitch({ rejectsWith: new Error("no copy") });
    await settled();
    expect(currentAudioOf(harness)).toBeNull();

    await nextAudio(harness);
    harness.engine.settleSwitch();
    await settled();

    expect(harness.engine.switches).toEqual([3, 2]);
    expect(currentAudioOf(harness)).toBe(2);
  });

  it.each([
    ["one", [audioTrack(1), audioTrack(2, { playable: false })]],
    ["none", [audioTrack(1, { playable: false })]],
    ["no Audio track at all", []],
  ])("does nothing when %s can be played (D4)", async (_, audioTracks) => {
    const harness = await withAudio(audioTracks);

    await nextAudio(harness);

    expect(harness.engine.switches).toEqual([]);
    expect(harness.logger.entries).toEqual([]);
    expect(await storedAudio(harness)).toEqual({});
  });
});
