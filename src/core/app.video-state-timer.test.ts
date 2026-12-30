// The regular write of the position during playback (STORE-11), through the app
// on a fake Clock (QA-3).
import { describe, expect, it } from "vitest";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { withVideo } from "./testing/open-video.ts";
import { storedOf } from "./testing/stored-video.ts";

/** The app with a video of a minute that has just started to play. */
async function withPlaying(): Promise<AppHarness> {
  const harness = await withVideo(60_000);
  harness.app.commands.run({ id: "play.toggle" });
  return harness;
}

/** Lets time go by, for the video too while it plays. */
async function pass({ clock, engine }: AppHarness, ms: number): Promise<void> {
  engine.advance(ms);
  clock.advance(ms);
  await settled();
}

/** How many writes of a Video state there have been. */
const writesOf = ({ storage }: AppHarness) => storage.writes.videoStates;

describe("while a video plays", () => {
  it("its position is written every 5 s", async () => {
    const harness = await withPlaying();

    await pass(harness, 4999);
    expect(writesOf(harness)).toBe(0);
    await pass(harness, 1);
    expect(writesOf(harness)).toBe(1);
    const stored = await storedOf(harness, "Episode 1.mp4");
    expect(stored?.content.positionMs).toBe(5000);

    await pass(harness, 4999);
    expect(writesOf(harness)).toBe(1);
    await pass(harness, 1);
    expect(writesOf(harness)).toBe(2);
  });

  it("waits for a slow write before the time of the next begins", async () => {
    const harness = await withPlaying();
    const letGo = harness.storage.holdWrites();
    await pass(harness, 5000);

    await pass(harness, 20_000);
    expect(writesOf(harness)).toBe(1);

    letGo();
    await settled();
    await pass(harness, 4999);
    expect(writesOf(harness)).toBe(1);
    await pass(harness, 1);
    expect(writesOf(harness)).toBe(2);
  });

  it("goes on being written after a write that failed (STORE-15)", async () => {
    const harness = await withPlaying();
    harness.storage.failWrites(new Error("broken"));
    await pass(harness, 5000);
    harness.storage.restore();

    await pass(harness, 5000);

    const stored = await storedOf(harness, "Episode 1.mp4");
    expect(stored?.content.positionMs).toBe(10_000);
    expect(harness.notices).toEqual([]);
  });
});

describe("no time runs", () => {
  it("before a video plays", async () => {
    const harness = await withVideo();

    await pass(harness, 60_000);

    expect(harness.clock.waiting).toBe(0);
    expect(writesOf(harness)).toBe(0);
  });

  it("while it is paused, so nothing more is written", async () => {
    const harness = await withPlaying();
    await pass(harness, 2000);

    harness.app.commands.run({ id: "play.toggle" });
    await pass(harness, 60_000);

    expect(harness.clock.waiting).toBe(0);
    // The one of the pause.
    expect(writesOf(harness)).toBe(1);
  });

  it("after it is closed", async () => {
    const harness = await withPlaying();

    await harness.open("Episode 2.mp4");
    await pass(harness, 60_000);

    expect(harness.clock.waiting).toBe(0);
    expect(writesOf(harness)).toBe(1);
  });

  it("after it was closed during a write", async () => {
    const harness = await withPlaying();
    const letGo = harness.storage.holdWrites();
    await pass(harness, 5000);

    await harness.open("Episode 2.mp4");
    letGo();
    await settled();

    expect(harness.clock.waiting).toBe(0);
  });

  it("twice after a pause and a play during a write", async () => {
    const harness = await withPlaying();
    const letGo = harness.storage.holdWrites();
    await pass(harness, 5000);

    harness.app.commands.run({ id: "play.toggle" });
    harness.app.commands.run({ id: "play.toggle" });
    letGo();
    await settled();

    expect(harness.clock.waiting).toBe(1);
  });
});
