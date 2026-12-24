// Track 1 from the SRT file picked with a video (OPEN-3, OPEN-15), through the
// app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { playbackOf } from "./testing/open-video.ts";
import { singleByteFile, srtFile } from "./testing/srt-file.ts";

/** The texts of the Cues of Track 1 that are active at `ms` of the video. */
function textsAt(harness: AppHarness, ms: number): string[] {
  harness.app.commands.run({ id: "play.seek-to", args: { ms } });
  if (!harness.track1) throw new Error("There is no Track 1.");
  return read(harness.track1.activeCues).map(({ runs }) =>
    runs.map(({ text }) => text).join(""),
  );
}

describe("app.open-file with an SRT file of the video's name", () => {
  it("loads it as Track 1, in sync with the video", async () => {
    const harness = new AppHarness();

    await harness.open("Film.mp4", srtFile("film.srt"));

    expect(harness.track1?.fileName).toBe("film.srt");
    expect(textsAt(harness, 1500)).toEqual(["Hello"]);
    expect(textsAt(harness, 2500)).toEqual([]);
    expect(textsAt(harness, 3000)).toEqual(["World"]);
    expect(harness.logger.entries).toEqual([]);
  });

  it("ignores the other files, other matching SRT files included (OPEN-4)", async () => {
    const harness = new AppHarness();

    await harness.open(
      srtFile("FILM.srt"),
      "notes.txt",
      "film.mp4",
      srtFile("film.srt"),
      "other.srt",
    );

    expect(harness.track1?.fileName).toBe("film.srt");
    expect(harness.notices).toEqual([
      {
        code: "open.files-ignored",
        params: { names: ["FILM.srt", "notes.txt", "other.srt"] },
      },
    ]);
  });

  it("reads it in the encoding the detector finds (SUB-2)", async () => {
    const harness = new AppHarness();
    harness.charsetDetector.labels = ["UTF-16BE"];
    // "é" as the one byte 0xE9 is not UTF-8, and read as UTF-16BE this text is
    // no SRT file.
    const srt = "1\n00:00:01,000 --> 00:00:02,000\ncaf\u00e9\n";

    await harness.open("film.mp4", singleByteFile("film.srt", srt));

    // The bytes are odd in number, so the text ends in U+FFFD.
    const params = { track: 1, file: "film.srt" };
    expect(harness.notices).toEqual([
      { code: "sub.unparsable", params },
      { code: "sub.wrong-encoding", params },
    ]);
  });

  it("opens and plays the video without waiting for the track", async () => {
    const harness = new AppHarness();
    const file = srtFile("film.srt");
    const release = file.holdReads();

    await harness.open("film.mp4", file);
    harness.app.commands.run({ id: "play.toggle" });
    await settled();
    expect(playbackOf(harness).paused).toBe(false);
    expect(harness.track1).toBeNull();

    release();
    await settled();
    expect(harness.track1?.fileName).toBe("film.srt");
  });

  it("keeps Track 1 in sync with the video that a Retry reopens", async () => {
    const harness = new AppHarness();
    await harness.open("film.mp4", srtFile("film.srt"));
    const track = harness.track1;
    harness.engine.fail(new Error("decode"));

    harness.app.commands.run({ id: "play.retry" });
    await settled();

    expect(harness.engines).toHaveLength(2);
    expect(harness.track1).toBe(track);
    expect(textsAt(harness, 3500)).toEqual(["World"]);
    harness.engine.seekTo(1500);
    expect(read(harness.track1!.activeCues)).toHaveLength(1);
  });

  it("drops it unread with a video that does not open (OPEN-7)", async () => {
    const harness = new AppHarness();
    await harness.open("current.mp4");
    const file = srtFile("film.srt", "");
    harness.nextOpen({ reason: "unsupported" });

    await harness.open("film.mp4", file);

    expect(file.reads).toBe(0);
    expect(harness.track1).toBeNull();
    expect(harness.logger.entries).toMatchObject([
      { code: "open.video-cannot-open" },
    ]);
    expect(harness.logger.entries).toHaveLength(1);
  });

  it("calls a bug in loading it an unexpected error (ERR-14)", async () => {
    const harness = new AppHarness();
    const cause = new TypeError("a bug");
    harness.textDecoding.decode = () => {
      throw cause;
    };

    await harness.open("film.mp4", srtFile("film.srt"));

    expect(harness.notices).toEqual([
      { code: "app.unexpected-error", params: {} },
    ]);
    expect(harness.logger.entries).toMatchObject([{ cause }]);
    expect(harness.playbackSession?.fileName).toBe("film.mp4");
  });
});

describe("Track 1 of a Playback session that has been replaced", () => {
  it.each([
    { read: "succeeds", cause: null },
    { read: "fails", cause: new Error("gone") },
  ])(
    "is dropped without a word when it was still being read and the read $read",
    async ({ cause }) => {
      const harness = new AppHarness();
      // A file that would be reported as unparsable.
      const file = srtFile("first.srt", "");
      const release = file.holdReads();
      await harness.open("first.mp4", file);
      const replaced = harness.playbackSession!;

      await harness.open("second.mp4");
      if (cause) file.makeUnreadable(cause);
      release();
      await settled();

      expect(read(replaced.tracks[1])).toBeNull();
      expect(harness.track1).toBeNull();
      expect(harness.logger.entries).toEqual([]);
      expect(harness.notices).toEqual([]);
    },
  );

  it("is closed when it was loaded", async () => {
    const harness = new AppHarness();
    await harness.open("first.mp4", srtFile("first.srt"));
    const track = harness.track1!;
    expect(textsAt(harness, 1500)).toEqual(["Hello"]);

    await harness.open("second.mp4");

    expect(read(track.activeCues)).toEqual([]);
  });

  it.each([
    { code: "sub.unparsable", text: "" },
    {
      code: "sub.partly-skipped",
      text: "junk\n00:00:01,000 --> 00:00:02,000\nHello",
    },
  ])("takes its $code Notice away with it (ERR-6)", async ({ code, text }) => {
    const harness = new AppHarness();
    await harness.open("first.mp4", srtFile("first.srt", text));
    expect(harness.notices).toMatchObject([{ code }]);

    await harness.open("second.mp4");

    expect(harness.notices).toEqual([]);
  });

  it("leaves the Notice about the new video's own SRT file", async () => {
    const harness = new AppHarness();
    await harness.open("first.mp4", srtFile("first.srt", ""));

    await harness.open("second.mp4", srtFile("second.srt", ""));

    expect(harness.notices).toEqual([
      { code: "sub.unparsable", params: { track: 1, file: "second.srt" } },
    ]);
  });
});
