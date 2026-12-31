// The two Subtitle tracks of a Playback session: loading, replacing, unloading,
// showing and hiding them, each on its own (PLAY-14, SUB-34, SUB-43).
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { FONT_SIZE_STEP_PERCENT } from "./subtitles/font-size.ts";
import { srtFile } from "./testing/srt-file.ts";
import { srtText } from "./testing/srt-text.ts";
import { activeTexts, withSession } from "./testing/tracks-harness.ts";

/** A file of one Cue with this text, from `startMs` for 1 s. */
const oneCue = (name: string, text: string, startMs = 1000) =>
  srtFile(name, srtText([{ startMs, endMs: startMs + 1000, text }]));

describe("the Subtitle tracks of a Playback session", () => {
  it("are loaded side by side, each with the times of its own file", async () => {
    const harness = await withSession();

    await harness.place(1).load(oneCue("en.srt", "Hello", 1000));
    await harness.place(2).load(oneCue("cs.srt", "Ahoj", 1500));

    expect(harness.track(1).fileName).toBe("en.srt");
    expect(harness.track(2).fileName).toBe("cs.srt");
    /** The Cue texts that both tracks show at this time of the video. */
    const at = (ms: number) => {
      harness.seekTo(ms);
      return [activeTexts(harness.track(1)), activeTexts(harness.track(2))];
    };
    expect(at(1200)).toEqual([["Hello"], []]);
    expect(at(1700)).toEqual([["Hello"], ["Ahoj"]]);
    expect(at(2200)).toEqual([[], ["Ahoj"]]);
    expect(harness.logger.entries).toEqual([]);
  });

  it("are unloaded each on its own", async () => {
    const harness = await withSession();
    await harness.place(1).load(oneCue("en.srt", "Hello"));
    await harness.place(2).load(oneCue("cs.srt", "Ahoj"));
    harness.seekTo(1500);
    const unloaded = harness.track(1);

    harness.place(1).unload();

    expect(harness.trackOrNull(1)).toBeNull();
    expect(activeTexts(unloaded)).toEqual([]);
    expect(activeTexts(harness.track(2))).toEqual(["Ahoj"]);
  });

  it("are replaced each on its own", async () => {
    const harness = await withSession();
    await harness.place(1).load(oneCue("en.srt", "Hello"));
    await harness.place(2).load(oneCue("cs.srt", "Ahoj"));
    harness.seekTo(1500);
    const replaced = harness.track(2);
    const other = harness.track(1);

    await harness.place(2).load(oneCue("de.srt", "Hallo"));

    expect(harness.track(2).fileName).toBe("de.srt");
    expect(activeTexts(harness.track(2))).toEqual(["Hallo"]);
    expect(activeTexts(replaced)).toEqual([]);
    expect(harness.track(1)).toBe(other);
    expect(activeTexts(other)).toEqual(["Hello"]);
  });

  it("are hidden and shown each on its own, and a hidden one follows the video (SUB-27, SUB-34)", async () => {
    const harness = await withSession();
    await harness.place(1).load(oneCue("en.srt", "Hello"));
    await harness.place(2).load(oneCue("cs.srt", "Ahoj"));
    const [one, two] = [harness.track(1), harness.track(2)];
    expect([read(one.visible), read(two.visible)]).toEqual([true, true]);

    harness.place(2).toggleVisible();

    expect([read(one.visible), read(two.visible)]).toEqual([true, false]);
    expect(harness.track(2)).toBe(two);
    harness.seekTo(1500);
    expect(activeTexts(two)).toEqual(["Ahoj"]);

    harness.place(2).toggleVisible();

    expect([read(one.visible), read(two.visible)]).toEqual([true, true]);
  });
});

describe("the font size of a Subtitle track (SUB-40)", () => {
  it("is 5 % at first and is set for one track", async () => {
    const harness = await withSession();
    await harness.place(1).load(srtFile("en.srt"));
    await harness.place(2).load(srtFile("cs.srt"));
    /** The font sizes of Track 1 and Track 2, in percent. */
    const sizes = () =>
      ([1, 2] as const).map((n) => read(harness.track(n).fontSizePercent));
    expect(sizes()).toEqual([5, 5]);

    harness.place(2).setFontSize(7.5);

    expect(sizes()).toEqual([5, 7.5]);
  });

  it.each([
    { percent: 2, gives: 2 },
    { percent: 1.5, gives: 2 },
    { percent: 10, gives: 10 },
    { percent: 10.5, gives: 10 },
    { percent: 5.3, gives: 5.3 },
    { percent: 5.04, gives: 5 },
    { percent: 6.75, gives: 6.8 },
    { percent: 1.96, gives: 2 },
    { percent: 10.04, gives: 10 },
  ])(
    "is $gives when $percent is set: 2 to 10, to 0.1",
    async ({ percent, gives }) => {
      const harness = await withSession();
      await harness.place(1).load(srtFile("en.srt"));

      harness.place(1).setFontSize(percent);

      expect(read(harness.track(1).fontSizePercent)).toBe(gives);
    },
  );

  it("goes by a step of 0.5 from 5.3 to exactly 5.8 and back", async () => {
    const harness = await withSession();
    await harness.place(1).load(srtFile("en.srt"));
    /** The font size of the track, in percent. */
    const size = () => read(harness.track(1).fontSizePercent);
    harness.place(1).setFontSize(5.3);

    harness.place(1).setFontSize(size() + FONT_SIZE_STEP_PERCENT);
    expect(size()).toBe(5.8);
    harness.place(1).setFontSize(size() - FONT_SIZE_STEP_PERCENT);
    expect(size()).toBe(5.3);
  });

  it("is kept for the next file in the same place, also of the next video (SUB-43, STORE-2)", async () => {
    const harness = await withSession();
    const place = harness.place(1);
    /** The font size of one track, in percent. */
    const size = (number: 1 | 2) => read(harness.track(number).fontSizePercent);
    await place.load(srtFile("en.srt"));
    place.setFontSize(8);

    await place.load(srtFile("replacing.srt"));
    expect(size(1)).toBe(8);

    place.unload();
    await place.load(srtFile("after-unloading.srt"));
    await harness.place(2).load(srtFile("cs.srt"));
    expect([size(1), size(2)]).toEqual([8, 5]);

    await harness.open("next.mp4", srtFile("next.srt"));
    expect(size(1)).toBe(8);
  });
});
