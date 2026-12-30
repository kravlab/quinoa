// What happens when a video does not open (OPEN-7, ARCH-23), through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakePickedFile } from "./testing/fake-picked-file.ts";

describe("app.open-file with a video that cannot be opened", () => {
  it("reports it and shows it in the empty video area", async () => {
    const harness = new AppHarness();
    harness.nextOpen({ reason: "unsupported" });

    await harness.open("Episode 1.mkv");

    const report = {
      code: "open.video-cannot-open",
      params: { file: "Episode 1.mkv", reason: "unsupported" },
    };
    expect(harness.notices).toEqual([report]);
    expect(harness.openFailure).toEqual(report);
    expect(harness.logger.entries).toMatchObject([
      { ...report, level: "error", cause: { name: "VideoOpenError" } },
    ]);
    expect(harness.playbackSession).toBeNull();
    expect(harness.engine.closed).toBe(true);
  });

  it("keeps the current Playback session playing and only gives the Notice", async () => {
    const harness = new AppHarness();
    await harness.open("current.mp4");
    const { playbackSession, engine } = harness;
    engine.play();
    harness.nextOpen({ reason: "unreadable" });

    await harness.open("Episode 1.mp4");

    expect(harness.playbackSession).toBe(playbackSession);
    expect(engine.closed).toBe(false);
    expect(read(engine.playback).paused).toBe(false);
    expect(harness.notices).toEqual([
      {
        code: "open.video-cannot-open",
        params: { file: "Episode 1.mp4", reason: "unreadable" },
      },
    ]);
    expect(harness.openFailure).toBeNull();
  });

  it("takes back what it showed once a video opens (ERR-6)", async () => {
    const harness = new AppHarness();
    harness.nextOpen({ reason: "unsupported" });
    await harness.open("a.mkv");
    await harness.open("a.mp4", "b.mp4");

    await harness.open("c.mp4", "d.srt");

    expect(harness.openFailure).toBeNull();
    // The warning is about this pick, so it stays.
    expect(harness.notices).toEqual([
      { code: "open.files-ignored", params: { names: ["d.srt"] } },
    ]);
  });
});

describe("app.open-file while a video is loading", () => {
  /** The file names of the Playback sessions there have been; null for none. */
  const playbackSessionsOf = ({ app }: AppHarness) => {
    const names: (string | null)[] = [];
    app.player.playbackSession.subscribe((playbackSession) => {
      names.push(playbackSession?.fileName ?? null);
    });
    return names;
  };

  it("gives up the video that is loading for a newly picked one", async () => {
    const harness = new AppHarness();
    const playbackSessions = playbackSessionsOf(harness);
    harness.nextOpen("pending");
    await harness.open("first.mp4");

    await harness.open("second.mp4");

    expect(playbackSessions).toEqual([null, "second.mp4"]);
    expect(harness.engines.map(({ closed }) => closed)).toEqual([true, false]);
    // A cancellation is not an error (ARCH-23).
    expect(harness.logger.entries).toEqual([]);
  });

  // The engine may have loaded the video just before the signal fires, too late
  // to reject but before the Playback session has appeared. The new pick is made from the
  // report of the metadata because only that falls between the two.
  it("gives up a video that has just loaded for a newly picked one", async () => {
    const harness = new AppHarness();
    const playbackSessions = playbackSessionsOf(harness);
    harness.nextOpen("pending");
    await harness.open("first.mp4");
    const [first] = harness.engines;
    harness.fileAccess.nextPick([new FakePickedFile("second.mp4")]);
    first?.playback.subscribe(({ durationMs }) => {
      if (durationMs !== null)
        harness.app.commands.run({ id: "app.open-file" });
    });

    first?.settleOpen({ durationMs: 5000 });
    await settled();

    expect(playbackSessions).toEqual([null, "second.mp4"]);
    expect(first?.closed).toBe(true);
  });

  it("goes on loading when the user closes the dialog", async () => {
    const harness = new AppHarness();
    harness.nextOpen("pending");
    await harness.open("first.mp4");

    harness.fileAccess.nextPick("cancelled");
    harness.app.commands.run({ id: "app.open-file" });
    await settled();
    harness.engine.settleOpen({ durationMs: 5000 });
    await settled();

    expect(harness.playbackSession?.fileName).toBe("first.mp4");
  });

  // A Notice of such a pick would be taken away unread if the video that is
  // loading still opened (ERR-6).
  it.each([
    { kind: "no video", names: ["a.srt"] },
    { kind: "several videos", names: ["a.mp4", "b.mp4"] },
  ])(
    "gives up the video that is loading for a pick with $kind",
    async ({ names }) => {
      const harness = new AppHarness();
      harness.nextOpen("pending");
      await harness.open("first.mp4");

      await harness.open(...names);
      harness.engine.settleOpen({ durationMs: 5000 });
      await settled();

      expect(harness.playbackSession).toBeNull();
      expect(harness.engine.closed).toBe(true);
      expect(harness.notices).toEqual([
        { code: "open.no-single-video", params: {} },
      ]);
    },
  );
});
