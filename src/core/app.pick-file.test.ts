// Picking a file for one Subtitle track of the open Playback session, through
// the app (PLAY-14, PLAY-27, SUB-12, SUB-43).
import { describe, expect, it } from "vitest";
import type { CommandCall } from "./commands.ts";
import type { TrackNumber } from "./subtitles/track-number.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { withVideo } from "./testing/open-video.ts";
import { srtFile } from "./testing/srt-file.ts";

const openFile: CommandCall = { id: "app.open-file" };

/** The command that picks a file for this track. */
const pickFile = (track: TrackNumber): CommandCall => ({
  id: "sub.pick-file",
  args: { track },
});

/** Runs a command and lets what it began go as far as it can. */
async function run(harness: AppHarness, call: CommandCall): Promise<void> {
  harness.app.commands.run(call);
  await settled();
}

describe("sub.pick-file", () => {
  it.each([
    { track: 1, other: 2 },
    { track: 2, other: 1 },
  ] as const)(
    "loads the picked file as Track $track and leaves Track $other",
    async ({ track, other }) => {
      const harness = await withVideo();
      await harness.pickFile(other, srtFile("other.srt"));
      const stays = harness.trackOrNull(other);

      await harness.pickFile(track, srtFile("picked.srt"));

      expect(harness.track(track).fileName).toBe("picked.srt");
      expect(harness.track(other)).toBe(stays);
      expect(stays?.fileName).toBe("other.srt");
      expect(harness.notices).toEqual([]);
    },
  );

  it("asks in a dialog that takes one file (PLAY-27)", async () => {
    const harness = await withVideo();

    await harness.pickFile(2, srtFile("cs.srt"));

    expect(harness.fileAccess.oneFileDialogsShown).toBe(1);
  });

  it.each([1, 2] as const)(
    "keeps Track %s when the picked file is rejected (SUB-12)",
    async (track) => {
      const harness = await withVideo();
      await harness.pickFile(track, srtFile("good.srt"));
      const stays = harness.track(track);

      await harness.pickFile(track, srtFile("notes.txt", "no cues here"));

      expect(harness.track(track)).toBe(stays);
      expect(harness.notices).toEqual([
        { code: "sub.format-not-recognized", params: { file: "notes.txt" } },
      ]);
    },
  );

  it("changes nothing when the user closes the dialog", async () => {
    const harness = await withVideo();
    await harness.pickFile(1, srtFile("first.srt"));
    const stays = harness.track(1);
    harness.fileAccess.nextPick("cancelled");

    await run(harness, pickFile(1));

    expect(harness.track(1)).toBe(stays);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([]);
  });

  it("shows no dialog while no video is open", async () => {
    const harness = new AppHarness();

    await run(harness, pickFile(1));
    await run(harness, pickFile(2));

    expect(harness.fileAccess.dialogsShown).toBe(0);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([]);
  });

  // A video that was still loading when the dialog opened replaces the session.
  it("loads nothing when the session is replaced while the dialog is open", async () => {
    const harness = await withVideo();
    harness.nextOpen("pending");
    await harness.open("next.mp4");
    const loading = harness.engine;
    const choose = harness.fileAccess.nextPickPending();
    await run(harness, pickFile(1));
    loading.settleOpen({ durationMs: 10_000 });
    await settled();
    expect(harness.playbackSession?.fileName).toBe("next.mp4");
    // A file that would be reported as unparsable.
    const file = srtFile("late.srt", "");

    choose([file]);
    await settled();

    expect(harness.trackOrNull(1)).toBeNull();
    expect(file.reads).toBe(0);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([]);
  });
});

// A browser shows one file dialog at a time.
describe("the one file dialog of sub.pick-file and app.open-file", () => {
  it("keeps Open from showing another while a track's file is picked", async () => {
    const harness = await withVideo();
    const choose = harness.fileAccess.nextPickPending();
    await run(harness, pickFile(1));
    const shown = harness.fileAccess.dialogsShown;

    await run(harness, openFile);

    expect(harness.fileAccess.dialogsShown).toBe(shown);
    choose("cancelled");
    await settled();
    expect(harness.notices).toEqual([]);
  });

  it("keeps a track's file from being picked while Open asks for files", async () => {
    const harness = await withVideo();
    const choose = harness.fileAccess.nextPickPending();
    await run(harness, openFile);
    const shown = harness.fileAccess.dialogsShown;

    await run(harness, pickFile(1));

    expect(harness.fileAccess.dialogsShown).toBe(shown);
    choose("cancelled");
    await settled();
    expect(harness.notices).toEqual([]);
  });

  it("is shown once for two tracks, and again after it has been closed", async () => {
    const harness = await withVideo();
    const choose = harness.fileAccess.nextPickPending();
    await run(harness, pickFile(1));
    const shown = harness.fileAccess.dialogsShown;

    await run(harness, pickFile(2));
    expect(harness.fileAccess.dialogsShown).toBe(shown);
    choose([srtFile("one.srt")]);
    await settled();
    await harness.pickFile(2, srtFile("two.srt"));

    expect(harness.track(1).fileName).toBe("one.srt");
    expect(harness.track(2).fileName).toBe("two.srt");
    expect(harness.notices).toEqual([]);
  });

  it("can be shown again after it could not be", async () => {
    const harness = await withVideo();
    harness.fileAccess.nextPickFails(new Error("no dialog"));
    await run(harness, pickFile(1));
    expect(harness.notices).toMatchObject([{ code: "app.unexpected-error" }]);

    await harness.pickFile(1, srtFile("one.srt"));

    expect(harness.track(1).fileName).toBe("one.srt");
  });
});
