// A switch to another Audio track that fails, through the app.
import { describe, expect, it } from "vitest";
import { settled } from "./testing/app-harness.ts";
import {
  AUDIO_FAILED,
  chooseAudio,
  currentAudioOf,
  followAudioFeedback,
  storedAudio,
  withAudio,
} from "./testing/audio-tracks.ts";
import { PLAY_FAILED } from "./testing/broken-video.ts";

const cause = new Error("no copy");

describe("a switch that fails", () => {
  it("leaves the Audio track heard before, with a Notice (D6)", async () => {
    const harness = await withAudio();
    harness.engine.refuseSwitch(cause);
    const told = followAudioFeedback(harness);

    await chooseAudio(harness, 2);

    expect(currentAudioOf(harness)).toBe(1);
    expect(harness.notices).toEqual([AUDIO_FAILED]);
    // No unexpected error either: the command has done its work.
    expect(harness.logger.entries).toEqual([
      { ...AUDIO_FAILED, level: "error", cause },
    ]);
    expect(told).toEqual([]);
    expect(await storedAudio(harness)).toEqual({});
  });

  it("is only logged when it has also broken playback", async () => {
    const harness = await withAudio();
    harness.engine.holdSwitches();
    await chooseAudio(harness, 2);
    const broken = new Error("no way back");

    harness.engine.fail(broken);
    harness.engine.settleSwitch({ rejectsWith: cause });
    await settled();

    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([
      { ...PLAY_FAILED, level: "error", cause: broken },
      { ...AUDIO_FAILED, level: "error", cause },
    ]);
  });
});

describe("the Notice about a failed switch", () => {
  it("goes once another switch succeeds (ERR-6)", async () => {
    const harness = await withAudio();
    harness.engine.holdSwitches();
    await chooseAudio(harness, 2);
    harness.engine.settleSwitch({ rejectsWith: cause });
    await settled();

    await chooseAudio(harness, 4);
    expect(harness.notices).toEqual([AUDIO_FAILED]);
    harness.engine.settleSwitch();
    await settled();

    expect(harness.notices).toEqual([]);
  });

  it("goes once another video opens (ERR-6)", async () => {
    const harness = await withAudio();
    harness.engine.refuseSwitch(cause);
    await chooseAudio(harness, 2);

    await harness.open("Episode 2.mp4");

    expect(harness.notices).toEqual([]);
  });
});
