// What a Playback session tells its owner about the state of its Subtitle
// tracks, to be written into the Video state (STORE-4, STORE-10).
import { describe, expect, it } from "vitest";
import { settled } from "./testing/app-harness.ts";
import { srtBytes, srtFile } from "./testing/srt-file.ts";
import {
  rememberedTrack,
  TracksHarness,
  withRemembered,
  withSession,
} from "./testing/tracks-harness.ts";

describe("the state of the Subtitle tracks", () => {
  it("is told when a track is loaded, with all a track has", async () => {
    const harness = await withSession();

    await harness.place(2).load(srtFile("en.srt"));
    await settled();

    expect(harness.told).toEqual([
      {
        1: null,
        2: {
          fileName: "en.srt",
          bytes: srtBytes(),
          format: "srt",
          frameRates: { source: null, target: null },
          offsetMs: 0,
          fontSizePercent: 5,
          encoding: null,
          visible: true,
        },
      },
    ]);
  });

  it("is told without a track once it is unloaded", async () => {
    const harness = await withRemembered(rememberedTrack());

    harness.place(1).unload();
    // Nothing is in the places now, so this changes nothing.
    harness.place(1).unload();
    harness.place(2).unload();
    await settled();

    expect(harness.told).toEqual([{ 1: null, 2: null }]);
  });

  it("is told when a track is hidden or shown", async () => {
    const harness = await withRemembered(rememberedTrack());

    harness.place(1).toggleVisible();
    harness.place(1).toggleVisible();
    harness.place(2).toggleVisible();
    await settled();

    expect(harness.told.map((tracks) => tracks[1]?.visible)).toEqual([
      false,
      true,
    ]);
  });

  it("is told when the font size changes, not when it stays", async () => {
    const harness = await withRemembered(rememberedTrack());

    harness.place(1).setFontSize(5.04);
    harness.place(1).setFontSize(6);
    harness.place(1).setFontSize(6);
    await settled();

    expect(harness.told.map((tracks) => tracks[1]?.fontSizePercent)).toEqual([
      6,
    ]);
  });

  it("is told when the encoding chosen by hand changes", async () => {
    // Read as UTF-8 by the automatic choice, which is not kept.
    const harness = await withRemembered(rememberedTrack());

    harness.place(1).setEncoding("auto");
    harness.place(1).setEncoding("UTF-8");
    harness.place(1).setEncoding("UTF-8");
    harness.place(1).setEncoding("windows-1252");
    harness.place(1).setEncoding("auto");
    harness.place(1).setEncoding("auto");
    await settled();

    expect(harness.told.map((tracks) => tracks[1]?.encoding)).toEqual([
      "UTF-8",
      "windows-1252",
      null,
    ]);
  });

  it("is told when a frame rate is picked, not picked again", async () => {
    const harness = await withRemembered(null, rememberedTrack());

    harness.place(2).setFrameRate("source", "25");
    harness.place(2).setFrameRate("source", "25");
    harness.place(1).setFrameRate("source", "25");
    await settled();

    expect(harness.told.map((tracks) => tracks[2]?.frameRates)).toEqual([
      { source: "25", target: null },
    ]);
  });

  it("is told when the offset changes, not when it stays", async () => {
    const harness = await withRemembered(rememberedTrack());

    harness.place(1).resetOffset();
    harness.place(1).stepOffset(100);
    harness.place(1).stepOffset(0);
    harness.place(1).resetOffset();
    harness.place(2).stepOffset(100);
    await settled();

    expect(harness.told.map((tracks) => tracks[1]?.offsetMs)).toEqual([100, 0]);
  });

  it("is told when an offset is set, not when it is the one there is", async () => {
    const harness = await withRemembered(rememberedTrack());

    harness.place(1).setOffset(0);
    harness.place(1).setOffset(23_250);
    harness.place(1).setOffset(23_250);
    await settled();

    expect(harness.told.map((tracks) => tracks[1]?.offsetMs)).toEqual([23_250]);
  });

  it("holds a restored track as it was", async () => {
    const kept = rememberedTrack({ offsetMs: 300, encoding: "windows-1252" });
    const harness = await withRemembered(kept);
    await settled();
    // Restoring is no change.
    expect(harness.told).toEqual([]);

    await harness.place(2).load(srtFile("en.srt"));
    await settled();

    const held = harness.told[0]?.[1];
    expect(held).toEqual(kept);
  });

  it("is not told by a load that leaves the track as it is", async () => {
    const harness = new TracksHarness();
    harness.remembered = { 1: rememberedTrack(), 2: null };
    // The remembered bytes, picked with the video (STORE-9).
    await harness.open("film.mp4", srtFile("film.srt"));
    const unreadable = srtFile("gone.srt");
    unreadable.makeUnreadable();

    await harness.place(1).load(unreadable);
    await settled();

    expect(harness.told).toEqual([]);
  });

  it("is still held by the last write of a closed session", async () => {
    const harness = await withRemembered(rememberedTrack());

    await harness.open("next.mp4");
    await settled();

    expect(harness.told).toEqual([{ 1: rememberedTrack(), 2: null }]);
  });
});
