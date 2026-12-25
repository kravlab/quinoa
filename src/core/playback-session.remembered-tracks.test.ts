// The Subtitle tracks that a Playback session starts with from a Video state
// (STORE-7 to STORE-9).
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import type { TrackState } from "./subtitles/track-state.ts";
import { settled } from "./testing/app-harness.ts";
import type { FakePickedFile } from "./testing/fake-picked-file.ts";
import { srtBytes, srtFile, TWO_CUES } from "./testing/srt-file.ts";
import {
  activeTexts,
  rememberedTrack,
  TracksHarness,
  withRemembered,
} from "./testing/tracks-harness.ts";

/** A Cue "cafe" with an acute accent, in UTF-8. */
const CAFE = srtBytes("1\n00:00:01,000 --> 00:00:02,000\ncaf\u00e9\n");

describe("a remembered Subtitle track", () => {
  it("is there when its video opens, built from its bytes", async () => {
    const harness = await withRemembered(
      rememberedTrack({ fileName: "one.srt" }),
      rememberedTrack({ fileName: "two.srt" }),
    );

    harness.seekTo(1500);

    expect(harness.track(1).fileName).toBe("one.srt");
    expect(activeTexts(harness.track(1))).toEqual(["Hello"]);
    expect(harness.track(2).fileName).toBe("two.srt");
  });

  it("has the timing and the style it was left with", async () => {
    const frameRates = { source: "25", target: "50" } as const;
    const harness = await withRemembered(
      rememberedTrack({
        frameRates,
        offsetMs: 300,
        fontSizePercent: 8,
        visible: false,
      }),
    );

    // At half the times and 0.3 s later, "Hello" is from 0.8 s to 1.3 s.
    harness.seekTo(900);

    const track = harness.track(1);
    expect(activeTexts(track)).toEqual(["Hello"]);
    expect(read(track.frameRates)).toEqual(frameRates);
    expect(read(track.offsetMs)).toBe(300);
    expect(read(track.fontSizePercent)).toBe(8);
    expect(read(track.visible)).toBe(false);
  });

  it.each([
    { encoding: null, chosenBy: "utf-8", used: "UTF-8", text: "caf\u00e9" },
    {
      encoding: "windows-1252",
      chosenBy: "manual",
      used: "windows-1252",
      // The two bytes of the accented letter, each read on its own.
      text: "caf\u00c3\u00a9",
    },
  ] as const)(
    "is read in $used when the encoding stored is $encoding",
    async ({ encoding, chosenBy, used, text }) => {
      const harness = await withRemembered(
        rememberedTrack({ bytes: CAFE, encoding }),
      );

      harness.seekTo(1500);

      const track = harness.track(1);
      expect(read(track.encoding)).toEqual({ encoding: used, chosenBy });
      expect(activeTexts(track)).toEqual([text]);
    },
  );

  it("shows what is wrong with its text only on itself (STORE-8)", async () => {
    const harness = await withRemembered(
      rememberedTrack({ bytes: srtBytes("No timing line.\n") }),
    );

    const problems = read(harness.track(1).problems);

    expect(problems.map(({ code }) => code)).toEqual(["sub.unparsable"]);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([]);
  });

  it("reports what a later choice of the encoding finds (SUB-44)", async () => {
    const harness = await withRemembered(
      rememberedTrack({ bytes: srtBytes("No timing line.\n") }),
    );

    harness.place(1).setEncoding("windows-1252");

    expect(harness.notices).toEqual([
      { code: "sub.unparsable", params: { track: 1, file: "kept.srt" } },
    ]);
  });

  it("gives no on-screen feedback for what it restores (SUB-37)", async () => {
    const harness = await withRemembered(
      rememberedTrack({
        frameRates: { source: "25", target: "24" },
        offsetMs: 300,
      }),
    );

    expect(read(harness.session.feedback)).toBeNull();
  });

  it("leaves its font size to the next load into its place", async () => {
    const harness = await withRemembered(
      rememberedTrack({ fontSizePercent: 8 }),
    );
    harness.place(1).unload();

    await harness.place(1).load(srtFile("new.srt"));

    expect(read(harness.track(1).fontSizePercent)).toBe(8);
    // The user has not chosen it now, so the App settings are not told; they are
    // told of a size that the user does choose.
    await settled();
    expect(harness.chosenFontSizes).toEqual([]);
    harness.place(1).setFontSize(9);
    await settled();
    expect(harness.chosenFontSizes).toEqual([{ 1: 9, 2: null }]);
  });
});

/** A remembered track with something changed about all that can be. */
const CHANGED = rememberedTrack({
  frameRates: { source: "25", target: "24" },
  offsetMs: 300,
  fontSizePercent: 8,
  encoding: "windows-1252",
  visible: false,
});

/** Opens the video anew: `remembered` as Track 1, `picked` beside it. */
async function openWith(
  remembered: TrackState,
  picked: FakePickedFile,
): Promise<TracksHarness> {
  const harness = new TracksHarness();
  harness.remembered = { 1: remembered, 2: null };
  await harness.open("film.mp4", picked);
  return harness;
}

describe("an SRT file picked together with a video that was watched", () => {
  it("leaves Track 1 as it was for equal bytes (STORE-9)", async () => {
    const harness = await openWith(CHANGED, srtFile("film.srt"));

    const track = harness.track(1);
    expect(track.fileName).toBe("kept.srt");
    expect(read(track.offsetMs)).toBe(300);
    expect(read(track.visible)).toBe(false);
    expect(read(track.encoding)).toEqual({
      encoding: "windows-1252",
      chosenBy: "manual",
    });
  });

  it("replaces Track 1 and resets all but its size otherwise", async () => {
    // As long as the remembered file, so that only the content differs.
    const other = srtFile("film.srt", TWO_CUES.replace("Hello", "Howdy"));

    const harness = await openWith(CHANGED, other);

    harness.seekTo(1500);
    const track = harness.track(1);
    expect(track.fileName).toBe("film.srt");
    expect(activeTexts(track)).toEqual(["Howdy"]);
    expect(read(track.frameRates)).toEqual({ source: null, target: null });
    expect(read(track.offsetMs)).toBe(0);
    expect(read(track.encoding).chosenBy).toBe("utf-8");
    expect(read(track.visible)).toBe(true);
    expect(read(track.fontSizePercent)).toBe(8);
  });

  it("leaves Track 1 when it cannot be read (SUB-12)", async () => {
    const file = srtFile("film.srt");
    file.makeUnreadable();

    const harness = await openWith(CHANGED, file);

    expect(harness.track(1).fileName).toBe("kept.srt");
    expect(harness.notices).toEqual([
      { code: "sub.file-not-readable", params: { file: "film.srt" } },
    ]);
  });

  it("leaves a remembered Track 2 as it was (STORE-9)", async () => {
    const harness = new TracksHarness();
    harness.remembered = { 1: null, 2: CHANGED };

    await harness.open("film.mp4", srtFile("film.srt"));

    expect(harness.track(1).fileName).toBe("film.srt");
    expect(harness.track(2).fileName).toBe("kept.srt");
    expect(read(harness.track(2).offsetMs)).toBe(300);
  });

  it("is not compared when picked in the Subtitles menu (SUB-13)", async () => {
    const harness = await withRemembered(CHANGED);

    await harness.place(1).load(srtFile("film.srt"));

    expect(harness.track(1).fileName).toBe("film.srt");
    expect(read(harness.track(1).offsetMs)).toBe(0);
  });
});
