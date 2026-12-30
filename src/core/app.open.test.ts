// The opening policy (OPEN-1 to OPEN-7), through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";

describe("app.open-file", () => {
  it("opens the picked video in an engine of its own", async () => {
    const harness = new AppHarness();
    expect(harness.playbackSession).toBeNull();

    await harness.open("Episode 1.mp4");

    expect(harness.playbackSession?.fileName).toBe("Episode 1.mp4");
    expect(harness.engine.file?.name).toBe("Episode 1.mp4");
  });

  it("shows no second dialog while one is open", async () => {
    const harness = new AppHarness();
    const choose = harness.fileAccess.nextPickPending();
    harness.app.commands.run({ id: "app.open-file" });

    harness.app.commands.run({ id: "app.open-file" });
    await settled();
    expect(harness.fileAccess.dialogsShown).toBe(1);
    expect(harness.logger.entries).toEqual([]);

    choose("cancelled");
    await settled();
    await harness.open("Episode 1.mp4");
    expect(harness.playbackSession?.fileName).toBe("Episode 1.mp4");
  });

  it("shows a dialog again after one that failed", async () => {
    const harness = new AppHarness();
    harness.fileAccess.nextPickFails(new Error("no dialog"));
    harness.app.commands.run({ id: "app.open-file" });
    await settled();

    await harness.open("Episode 1.mp4");

    expect(harness.playbackSession?.fileName).toBe("Episode 1.mp4");
    expect(harness.logger.entries).toMatchObject([
      { code: "app.unexpected-error" },
    ]);
  });

  it("changes nothing when the user closes the dialog", async () => {
    const harness = new AppHarness();
    await harness.open("current.mp4");
    const { playbackSession } = harness;

    harness.fileAccess.nextPick("cancelled");
    harness.app.commands.run({ id: "app.open-file" });
    await settled();

    expect(harness.playbackSession).toBe(playbackSession);
    expect(harness.engines).toHaveLength(1);
    expect(harness.logger.entries).toEqual([]);
  });

  it("names the other picked files in one warning (OPEN-4)", async () => {
    const harness = new AppHarness();

    await harness.open("b.txt", "Episode 1.mp4", "a.srt");

    expect(harness.playbackSession?.fileName).toBe("Episode 1.mp4");
    expect(harness.notices).toEqual([
      { code: "open.files-ignored", params: { names: ["b.txt", "a.srt"] } },
    ]);
  });

  it("warns of no ignored files when only the video was picked", async () => {
    const harness = new AppHarness();

    await harness.open("Episode 1.mp4");

    expect(harness.logger.entries).toEqual([]);
  });

  it("replaces the current Playback session only once the new video has loaded (OPEN-6)", async () => {
    const harness = new AppHarness();
    await harness.open("current.mp4");
    const [current] = harness.engines;
    current?.play();

    harness.nextOpen("pending");
    await harness.open("next.mp4");
    expect(harness.playbackSession?.fileName).toBe("current.mp4");
    expect(current?.closed).toBe(false);
    expect(read(harness.playbackSession!.playback).paused).toBe(false);

    harness.engine.settleOpen({ durationMs: 5000 });
    await settled();
    expect(harness.playbackSession?.fileName).toBe("next.mp4");
    expect(read(harness.playbackSession!.playback).durationMs).toBe(5000);
    expect(current?.closed).toBe(true);
    expect(harness.engine.closed).toBe(false);
  });

  it.each([
    { kind: "no video", names: ["a.srt", "b.txt"] },
    { kind: "several videos", names: ["a.mp4", "b.srt", "c.mkv"] },
  ])("opens nothing for a pick with $kind (OPEN-2)", async ({ names }) => {
    const harness = new AppHarness();
    await harness.open("current.mp4");
    const { playbackSession } = harness;

    await harness.open(...names);

    expect(harness.playbackSession).toBe(playbackSession);
    expect(harness.engines).toHaveLength(1);
    // Only this one: the other files are not reported as ignored.
    expect(harness.notices).toEqual([
      { code: "open.no-single-video", params: {} },
    ]);
    expect(harness.logger.entries).toMatchObject([
      { code: "open.no-single-video", level: "error" },
    ]);
  });
});
