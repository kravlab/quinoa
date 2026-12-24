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
