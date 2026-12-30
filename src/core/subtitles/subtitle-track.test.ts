// What a loaded Subtitle track shows while the video plays (SUB-27, SUB-40).
import { describe, expect, it } from "vitest";
import { createValue, read } from "../observable.ts";
import { INITIAL_PLAYBACK } from "../player-engine.ts";
import type { Cue } from "./model.ts";
import { createSubtitleTrack } from "./subtitle-track.ts";

/** A Cue without text: only its times matter here. */
const cue = (startMs: number, endMs: number): Cue => ({
  startMs,
  endMs,
  runs: [],
});

const first = cue(1000, 2000);
const second = cue(3000, 4000);

/** A track of two Cues over a playback that the test moves. */
function openTrack({ timeMs = 0 } = {}) {
  const playback = createValue({ ...INITIAL_PLAYBACK, timeMs });
  const controller = createSubtitleTrack({
    fileName: "film.srt",
    reading: {
      encoding: { encoding: "UTF-8", chosenBy: "utf-8" },
      cues: [first, second],
      problems: [],
    },
    fontSizePercent: 6.5,
    playback,
  });
  return { playback, controller, track: controller.track };
}

describe("createSubtitleTrack", () => {
  it("has the file name and the font size it is given", () => {
    const { track } = openTrack();

    expect(track.fileName).toBe("film.srt");
    expect(read(track.fontSizePercent)).toBe(6.5);
  });

  it("has the Active Cues of the time it starts at", () => {
    const { track } = openTrack({ timeMs: 1500 });

    expect(read(track.activeCues)).toEqual([first]);
  });

  it("follows the time forward and back", () => {
    const { playback, track } = openTrack();
    /** Moves the playback to this time and gives the Cues that are active then. */
    const at = (timeMs: number) => {
      playback.set({ ...playback.get(), timeMs });
      return read(track.activeCues);
    };

    expect(at(1200)).toEqual([first]);
    expect(at(3500)).toEqual([second]);
    expect(at(1999)).toEqual([first]);
    expect(at(2500)).toEqual([]);
  });

  it("tells its subscribers only when the list changed (SUB-27)", () => {
    const { playback, track } = openTrack();
    const lists: (readonly Cue[])[] = [];
    track.activeCues.subscribe((list) => lists.push(list));

    for (const timeMs of [1000, 1250, 1500, 1750]) {
      playback.set({ ...playback.get(), timeMs });
    }
    // A pause or a change of the duration leaves the time as it is.
    playback.set({ ...playback.get(), paused: false });
    playback.set({ ...playback.get(), durationMs: 5000 });

    // The empty list on subscribing, then the one change.
    expect(lists).toEqual([[], [first]]);
    expect(read(track.activeCues)).toBe(lists[1]);
  });

  it("is left empty by close and follows no more", () => {
    const { playback, controller, track } = openTrack({ timeMs: 1500 });

    controller.close();

    expect(read(track.activeCues)).toEqual([]);
    playback.set({ ...playback.get(), timeMs: 3500 });
    expect(read(track.activeCues)).toEqual([]);
  });
});

describe("the Frame rate correction and offset of a Subtitle track", () => {
  it("are off at first (SUB-30)", () => {
    const { track } = openTrack();

    expect(read(track.frameRates)).toEqual({ source: null, target: null });
    expect(read(track.offsetMs)).toBe(0);
  });

  // The playback of the test is paused, and stays where it is.
  it("has the Active Cues of a new offset at once (SUB-27)", () => {
    const { controller, track } = openTrack({ timeMs: 1500 });

    controller.setOffset(1000);
    expect(read(track.offsetMs)).toBe(1000);
    expect(read(track.activeCues)).toEqual([]);

    controller.setOffset(-2000);
    expect(read(track.activeCues)).toEqual([second]);
  });

  // From 50 to 25 frames a second the Cue of 1000 to 2000 runs from 2000 to 4000.
  it("has the Active Cues of a new correction once both rates are set (SUB-28)", () => {
    const { controller, track } = openTrack({ timeMs: 2500 });

    controller.setFrameRate("source", "50");
    expect(read(track.activeCues)).toEqual([]);
    controller.setFrameRate("target", "25");

    expect(read(track.frameRates)).toEqual({ source: "50", target: "25" });
    expect(read(track.activeCues)).toEqual([first]);
  });

  it("tells nobody when the frame rate set already is picked again", () => {
    const { controller, track } = openTrack();
    controller.setFrameRate("source", "25");
    const told: unknown[] = [];
    track.frameRates.subscribe((frameRates) => told.push(frameRates));

    controller.setFrameRate("source", "25");
    controller.setFrameRate("target", null);

    // Only what is told on subscribing.
    expect(told).toEqual([{ source: "25", target: null }]);
  });

  it("moves the Cues of a hidden track too (SUB-27)", () => {
    const { controller, track } = openTrack({ timeMs: 1500 });
    controller.toggleVisible();

    controller.setOffset(-2000);

    expect(read(track.activeCues)).toEqual([second]);
  });

  it("is kept by another reading of the file, which it applies to", () => {
    const { controller, track } = openTrack({ timeMs: 2500 });
    controller.setFrameRate("source", "50");
    controller.setFrameRate("target", "25");
    controller.setOffset(100);
    const reread = cue(1000, 2000);

    controller.setReading({
      encoding: { encoding: "windows-1252", chosenBy: "manual" },
      cues: [reread],
      problems: [],
    });

    expect(read(track.frameRates)).toEqual({ source: "50", target: "25" });
    expect(read(track.offsetMs)).toBe(100);
    expect(read(track.activeCues)).toEqual([reread]);
  });
});

describe("the Cue moves of a Subtitle track (PLAY-7)", () => {
  it("go among its Cues from the time of the video", () => {
    const { playback, controller } = openTrack({ timeMs: 1500 });

    expect(controller.cueTarget("next")).toBe(3001);
    playback.set({ ...playback.get(), timeMs: 3500 });
    expect(controller.cueTarget("previous")).toBe(1001);
  });

  // From 50 to 25 frames a second, then 100 ms later, the Cues start at 2100 and
  // 6100, and the one of the other reading at 4100.
  it("follow its correction, its offset and another reading", () => {
    const { controller } = openTrack({ timeMs: 2500 });
    controller.setFrameRate("source", "50");
    controller.setFrameRate("target", "25");
    controller.setOffset(100);
    expect(controller.cueTarget("next")).toBe(6101);

    controller.setReading({
      encoding: { encoding: "windows-1252", chosenBy: "manual" },
      cues: [cue(2000, 2500)],
      problems: [],
    });

    expect(controller.cueTarget("next")).toBe(4101);
  });
});
