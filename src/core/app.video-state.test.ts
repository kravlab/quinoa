// How a video opens with what is remembered of it (OPEN-10, OPEN-11, STORE-6 to
// STORE-9), through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { settled } from "./testing/app-harness.ts";
import { failureOf, PLAY_FAILED } from "./testing/broken-video.ts";
import { playbackOf } from "./testing/open-video.ts";
import { srtFile } from "./testing/srt-file.ts";
import { srtText } from "./testing/srt-text.ts";
import { recordOf, storedOf, visitWith } from "./testing/stored-video.ts";
import { rememberedTrack } from "./testing/tracks-harness.ts";
import { namedFile } from "./testing/video-file.ts";

describe("a video that has a Video state", () => {
  it("opens paused where it was left, with its speed and tracks (STORE-6)", async () => {
    const harness = await visitWith(
      recordOf("Episode 1.mp4", {
        speed: 1.5,
        positionMs: 4000,
        tracks: { 1: null, 2: rememberedTrack({ fileName: "two.srt" }) },
      }),
    );
    /** What the UI sees at the moment the session appears. */
    const first: unknown[] = [];
    harness.app.player.playbackSession.subscribe((session) => {
      if (!session) return;
      const { timeMs, paused } = read(session.playback);
      const two = read(session.tracks[2])?.fileName;
      first.push({ timeMs, paused, speed: read(session.speed), two });
    });

    await harness.open("Episode 1.mp4");

    expect(first).toEqual([
      { timeMs: 4000, paused: true, speed: 1.5, two: "two.srt" },
    ]);
    expect(playbackOf(harness)).toMatchObject({ timeMs: 4000, paused: true });
    expect(read(harness.engine.playback).timeMs).toBe(4000);
    expect(harness.engine.speed).toBe(1.5);
  });

  it("writes nothing as long as nothing changes", async () => {
    const harness = await visitWith(recordOf("Episode 1.mp4"));
    const before = harness.storage.writes.videoStates;

    await harness.open("Episode 1.mp4");

    expect(harness.storage.writes.videoStates).toBe(before);
  });

  it("opens at its end when it is shorter than it was", async () => {
    const harness = await visitWith(
      recordOf("Episode 1.mp4", { positionMs: 8000 }),
    );
    harness.nextOpen({ durationMs: 5000 });

    await harness.open("Episode 1.mp4");

    expect(playbackOf(harness).timeMs).toBe(5000);
  });

  it("keeps where it was left when its engine broke meanwhile", async () => {
    const harness = await visitWith(
      recordOf("Episode 1.mp4", { positionMs: 4000 }),
    );
    const letGo = harness.hasher.hold();
    await harness.open("Episode 1.mp4");

    harness.engine.fail(new Error("decode"));
    letGo();
    await settled();

    expect(failureOf(harness)).toEqual(PLAY_FAILED);
    expect(playbackOf(harness).timeMs).toBe(4000);
  });

  it("gets the SRT file picked with it in the place of Track 1 (STORE-9)", async () => {
    const kept = rememberedTrack({ fileName: "one.srt", offsetMs: 300 });
    const harness = await visitWith(
      recordOf("Episode 1.mp4", {
        positionMs: 4000,
        tracks: { 1: kept, 2: rememberedTrack({ fileName: "two.srt" }) },
      }),
    );
    const other = [{ startMs: 1000, endMs: 2000, text: "Other" }];
    const picked = srtFile("Episode 1.srt", srtText(other));

    await harness.open(namedFile("Episode 1.mp4"), picked);

    expect(harness.track(1).fileName).toBe("Episode 1.srt");
    expect(harness.track(2).fileName).toBe("two.srt");
    const stored = await storedOf(harness, "Episode 1.mp4");
    expect(stored?.content).toMatchObject({
      positionMs: 4000,
      tracks: { 1: { fileName: "Episode 1.srt", offsetMs: 0 } },
    });
  });
});
