// A video in an old format that needs the decoder (ADR 0005), through the app.
import { describe, expect, it } from "vitest";
import { actionsOf } from "./code-actions.ts";
import type { Report } from "./codes.ts";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakeConversionDecoder } from "./testing/fake-conversion-decoder.ts";
import { srtFile } from "./testing/srt-file.ts";

/** The app on a device without the decoder. */
const withoutDecoder = () =>
  new AppHarness({ conversionDecoder: new FakeConversionDecoder() });

/** What is said about a file that needs the decoder. */
const needsDecoder = (file: string): Report => ({
  code: "open.needs-decoder",
  params: { file },
});

/** Picks these files, whose video needs the decoder. */
async function openOld(
  harness: AppHarness,
  ...files: Parameters<AppHarness["open"]>
): Promise<void> {
  harness.nextOpen({ reason: "needs-decoder" });
  await harness.open(...files);
}

/** Runs the command with this id and waits as `open` does. */
async function run(
  harness: AppHarness,
  id: "app.download-decoder" | "app.download-decoder-and-open",
): Promise<void> {
  harness.app.commands.run({ id });
  await settled();
}

describe("app.open-file with a video that needs the decoder", () => {
  it("says so, with the way to get it, also in the empty video area", async () => {
    const harness = withoutDecoder();
    harness.nextOpen({ reason: "needs-decoder" });

    await harness.open("Holiday.avi");

    const report = needsDecoder("Holiday.avi");
    expect(harness.notices).toEqual([report]);
    expect(harness.openFailure).toEqual(report);
    expect(harness.logger.entries).toMatchObject([
      { ...report, level: "error", cause: { name: "VideoOpenError" } },
    ]);
    expect(actionsOf(report)).toEqual([
      { id: "app.download-decoder-and-open" },
      { id: "app.open-file" },
    ]);
  });
});

describe("app.download-decoder-and-open", () => {
  it("downloads the decoder and opens the pick again, SRT file and all", async () => {
    const harness = withoutDecoder();
    await openOld(harness, "Holiday.avi", srtFile("Holiday.srt"));

    await run(harness, "app.download-decoder-and-open");

    expect(read(harness.conversionDecoder.state)).toBe("present");
    expect(harness.playbackSession?.fileName).toBe("Holiday.avi");
    expect(harness.track1?.fileName).toBe("Holiday.srt");
    expect(harness.openFailure).toBeNull();
    expect(harness.notices).toEqual([]);
  });

  it.each([
    { kind: "a video that opens", picked: "new.mp4", session: "new.mp4" },
    { kind: "no video", picked: "a.srt", session: undefined },
  ])(
    "drops the wish for the refused pick at a newer pick with $kind",
    async ({ picked, session }) => {
      const harness = withoutDecoder();
      await openOld(harness, "Holiday.avi");
      const letGo = harness.conversionDecoder.downloads.hold();
      await run(harness, "app.download-decoder-and-open");

      await harness.open(picked);
      letGo();
      await settled();

      expect(read(harness.conversionDecoder.state)).toBe("present");
      expect(harness.playbackSession?.fileName).toBe(session);
      expect(
        harness.engines.filter(({ file }) => file?.name === "Holiday.avi"),
      ).toHaveLength(1);
    },
  );
});

describe("app.download-decoder after a refused pick", () => {
  it("takes back what was said, without opening the pick (ERR-6)", async () => {
    const harness = withoutDecoder();
    await openOld(harness, "Holiday.avi");

    await run(harness, "app.download-decoder");

    expect(harness.notices).toEqual([]);
    expect(harness.openFailure).toBeNull();
    expect(harness.playbackSession).toBeNull();
  });
});

describe("app.download-decoder-and-open with the decoder there already", () => {
  it("opens the refused pick at once", async () => {
    // The decoder arrived right after the engine had refused the file.
    const harness = new AppHarness();
    await openOld(harness, "Holiday.avi");

    await run(harness, "app.download-decoder-and-open");

    expect(harness.playbackSession?.fileName).toBe("Holiday.avi");
  });
});

/** What is said about a download that failed. */
const NOT_DOWNLOADED: Report = {
  code: "app.decoder-not-downloaded",
  params: {},
};

describe("a download of the decoder that fails", () => {
  it("is said in a Notice with the way to try again", async () => {
    const harness = withoutDecoder();
    await openOld(harness, "Holiday.avi");
    harness.conversionDecoder.downloads.fail(new Error("offline"));

    await run(harness, "app.download-decoder-and-open");

    expect(harness.notices).toEqual([
      NOT_DOWNLOADED,
      needsDecoder("Holiday.avi"),
    ]);
    expect(harness.logger.entries.at(-1)).toMatchObject({
      ...NOT_DOWNLOADED,
      level: "error",
      cause: { name: "DecoderDownloadError" },
    });
    expect(actionsOf(NOT_DOWNLOADED)).toEqual([{ id: "app.download-decoder" }]);
  });

  it("keeps the wish, so that a later download of any kind opens the pick", async () => {
    const harness = withoutDecoder();
    await openOld(harness, "Holiday.avi");
    harness.conversionDecoder.downloads.fail(new Error("offline"));
    await run(harness, "app.download-decoder-and-open");

    harness.conversionDecoder.downloads.restore();
    await run(harness, "app.download-decoder");

    expect(harness.playbackSession?.fileName).toBe("Holiday.avi");
    expect(harness.notices).toEqual([]);
  });
});
