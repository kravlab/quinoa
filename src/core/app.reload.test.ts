// What app.reload does with an open video (ERR-15). Without one it reloads at
// once, as app.unexpected.test.ts has it.
import { describe, expect, it } from "vitest";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { withVideo } from "./testing/open-video.ts";
import { storedOf } from "./testing/stored-video.ts";

/** The app with a video 4 s in, whose position is not stored yet. */
async function withPlaying(): Promise<AppHarness> {
  const harness = await withVideo();
  harness.app.commands.run({ id: "play.toggle" });
  harness.engine.advance(4000);
  return harness;
}

/** Runs the command and waits until nothing goes on but what is held up. */
async function reload(harness: AppHarness): Promise<void> {
  harness.app.commands.run({ id: "app.reload" });
  await settled();
}

describe("app.reload with a video open", () => {
  it("reloads once the position is written", async () => {
    const harness = await withPlaying();
    const letGo = harness.storage.holdWrites();

    await reload(harness);
    expect(harness.reloads).toBe(0);

    letGo();
    await settled();
    expect(harness.reloads).toBe(1);
    const stored = await storedOf(harness, "Episode 1.mp4");
    expect(stored?.content.positionMs).toBe(4000);
  });

  it("reloads also when the write fails", async () => {
    const harness = await withPlaying();
    harness.storage.failWrites(new Error("broken"));

    await reload(harness);

    expect(harness.reloads).toBe(1);
  });

  it("waits 1 s at most for a write that does not end", async () => {
    const harness = await withPlaying();
    harness.storage.holdWrites();
    await reload(harness);

    harness.clock.advance(999);
    await settled();
    expect(harness.reloads).toBe(0);
    harness.clock.advance(1);
    await settled();
    expect(harness.reloads).toBe(1);
  });

  it("waits 1 s at most for the write before a reload for a late takeover", async () => {
    const harness = await withPlaying();
    // The second one waits, and takes over only after the reload (BUILD-13).
    harness.appUpdates.install();
    harness.appUpdates.install();
    const letTakeoverGo = harness.appUpdates.holdTakeovers();
    await reload(harness);
    harness.clock.advance(3000);
    await settled();
    harness.storage.holdWrites();
    letTakeoverGo();
    await settled();

    harness.clock.advance(999);
    await settled();
    expect(harness.reloads).toBe(1);
    harness.clock.advance(1);
    await settled();
    expect(harness.reloads).toBe(2);
  });

  it("reloads once, however late the write ends", async () => {
    const harness = await withPlaying();
    const letGo = harness.storage.holdWrites();
    await reload(harness);
    harness.clock.advance(1000);

    letGo();
    await settled();

    expect(harness.reloads).toBe(1);
  });
});
