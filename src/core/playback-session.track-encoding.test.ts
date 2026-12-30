// The Subtitle encoding of a loaded track, and what is wrong with its text
// (SUB-5, SUB-6, SUB-7, SUB-14, SUB-18, SUB-44, ERR-4, ERR-6).
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { singleByteFile, srtFile } from "./testing/srt-file.ts";
import { srtText } from "./testing/srt-text.ts";
import { activeTexts, withSession } from "./testing/tracks-harness.ts";

/** The byte of "é" is not UTF-8. */
const CAFE = srtText([{ startMs: 1000, endMs: 2000, text: "caf\u00e9" }]);

/**
 * A session at 1.5 s of its video, with both tracks loaded from windows-1252
 * files that the detector takes for UTF-8.
 */
async function withMisdetected() {
  const harness = await withSession();
  harness.charsetDetector.labels = ["UTF-8"];
  harness.seekTo(1500);
  const files = [
    singleByteFile("fr.srt", CAFE),
    singleByteFile("es.srt", CAFE),
  ];
  await harness.place(1).load(files[0]!);
  await harness.place(2).load(files[1]!);
  return { harness, files };
}

describe("a Subtitle track whose text has U+FFFD (SUB-7)", () => {
  it("is loaded, with the warning as a Notice and as its problem", async () => {
    const { harness } = await withMisdetected();

    const problems = [
      { code: "sub.wrong-encoding", params: { track: 1, file: "fr.srt" } },
      { code: "sub.wrong-encoding", params: { track: 2, file: "es.srt" } },
    ];
    expect(read(harness.track(1).problems)).toEqual([problems[0]]);
    expect(read(harness.track(2).problems)).toEqual([problems[1]]);
    expect(harness.notices).toEqual(problems.toReversed());
    expect(harness.logger.entries).toMatchObject(problems);
  });
});

/** The report of a wrong encoding of Track 2 in `withMisdetected`. */
const WRONG_2 = {
  code: "sub.wrong-encoding",
  params: { track: 2, file: "es.srt" },
};

describe("the Notices about the text of a Subtitle track (ERR-6)", () => {
  it("go away when the track is unloaded, those of the other track stay", async () => {
    const { harness } = await withMisdetected();

    harness.place(1).unload();

    expect(harness.notices).toEqual([WRONG_2]);
  });

  it("go away when the track is replaced, those of the other track stay", async () => {
    const { harness } = await withMisdetected();

    await harness.place(1).load(srtFile("en.srt"));

    expect(harness.notices).toEqual([WRONG_2]);
    expect(read(harness.track(1).problems)).toEqual([]);
  });

  it("come anew when the same file is loaded again", async () => {
    const { harness, files } = await withMisdetected();

    await harness.place(1).load(files[0]!);

    expect(harness.notices).toMatchObject([{ params: { track: 1 } }, WRONG_2]);
  });

  it("go away for both tracks with their Playback session", async () => {
    const { harness } = await withMisdetected();

    await harness.open("next.mp4");

    expect(harness.notices).toEqual([]);
  });

  it("stay with the track when a new file is refused (SUB-12)", async () => {
    const { harness } = await withMisdetected();
    const track = harness.track(1);
    const { notices } = harness;

    await harness.place(1).load(srtFile("notes.txt", "Hello"));

    expect(harness.track(1)).toBe(track);
    expect(harness.notices).toEqual([
      { code: "sub.format-not-recognized", params: { file: "notes.txt" } },
      ...notices,
    ]);
  });
});

describe("another encoding for a Subtitle track (SUB-5, SUB-44)", () => {
  it("reads the kept bytes again, at once and for that track only", async () => {
    const { harness, files } = await withMisdetected();
    const track = harness.track(1);
    const cuesOf2 = read(harness.track(2).activeCues);
    expect(activeTexts(track)).toEqual(["caf\ufffd"]);
    expect(read(track.encoding)).toEqual({
      encoding: "UTF-8",
      chosenBy: "detector",
    });

    harness.place(1).setEncoding("windows-1252");

    expect(harness.track(1)).toBe(track);
    expect(activeTexts(track)).toEqual(["caf\u00e9"]);
    expect(read(track.encoding)).toEqual({
      encoding: "windows-1252",
      chosenBy: "manual",
    });
    expect(read(track.problems)).toEqual([]);
    expect(files[0]!.reads).toBe(1);
    expect(harness.notices).toEqual([WRONG_2]);
    expect(read(harness.track(2).activeCues)).toBe(cuesOf2);
    expect(read(harness.track(2).encoding).chosenBy).toBe("detector");
  });

  it("is chosen automatically again by Auto", async () => {
    const { harness, files } = await withMisdetected();
    const track = harness.track(1);
    harness.place(1).setEncoding("windows-1252");

    harness.place(1).setEncoding("auto");

    expect(read(track.encoding)).toEqual({
      encoding: "UTF-8",
      chosenBy: "detector",
    });
    expect(activeTexts(track)).toEqual(["caf\ufffd"]);
    const wrong = {
      code: "sub.wrong-encoding",
      params: { track: 1, file: "fr.srt" },
    };
    expect(read(track.problems)).toEqual([wrong]);
    expect(harness.notices).toEqual([wrong, WRONG_2]);
    expect(files[0]!.reads).toBe(1);
  });

  // UTF-16 makes no Cue of these bytes, and their number is odd.
  it("may leave a track with two problems and without Cues, to be mended", async () => {
    const harness = await withSession();
    harness.seekTo(1500);
    await harness.place(1).load(singleByteFile("fr.srt", CAFE));
    const track = harness.track(1);
    const params = { track: 1, file: "fr.srt" };

    harness.place(1).setEncoding("UTF-16LE");

    expect(activeTexts(track)).toEqual([]);
    expect(read(track.problems)).toEqual([
      { code: "sub.wrong-encoding", params },
      { code: "sub.unparsable", params },
    ]);
    expect(harness.notices.map(({ code }) => code)).toEqual([
      "sub.unparsable",
      "sub.wrong-encoding",
    ]);

    harness.place(1).setEncoding("windows-1252");

    expect(activeTexts(track)).toEqual(["caf\u00e9"]);
    expect(read(track.problems)).toEqual([]);
    expect(harness.notices).toEqual([]);
  });

  it("keeps the format that was recognized by the content (SUB-44)", async () => {
    const harness = await withSession();
    await harness.place(1).load(singleByteFile("subtitles.txt", CAFE));

    harness.place(1).setEncoding("UTF-16BE");

    expect(harness.logger.entries.at(-1)?.code).toBe("sub.unparsable");
    expect(harness.track(1).fileName).toBe("subtitles.txt");
  });

  it("reports the skipped blocks anew", async () => {
    const harness = await withSession();
    await harness.place(2).load(singleByteFile("fr.srt", `junk\n${CAFE}`));
    const before = harness.notices;
    expect(before).toMatchObject([
      { code: "sub.partly-skipped", params: { track: 2, count: 1 } },
    ]);

    harness.place(2).setEncoding("windows-1252");

    expect(harness.notices).toEqual(before);
    expect(harness.logger.entries).toHaveLength(2);
  });

  it("leaves a hidden track hidden, in its font size", async () => {
    const { harness } = await withMisdetected();
    harness.place(1).toggleVisible();
    harness.place(1).setFontSize(3);

    harness.place(1).setEncoding("windows-1252");

    expect(read(harness.track(1).visible)).toBe(false);
    expect(read(harness.track(1).fontSizePercent)).toBe(3);
  });
});

describe("a file loaded in place of a hidden track with a manual encoding", () => {
  it("is shown, in the encoding chosen automatically (SUB-43)", async () => {
    const { harness } = await withMisdetected();
    harness.place(1).setEncoding("windows-1252");
    harness.place(1).toggleVisible();

    await harness.place(1).load(srtFile("en.srt"));

    expect(read(harness.track(1).visible)).toBe(true);
    expect(read(harness.track(1).encoding)).toEqual({
      encoding: "UTF-8",
      chosenBy: "utf-8",
    });
  });
});
