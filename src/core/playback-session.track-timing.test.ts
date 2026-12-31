// The Frame rate correction and Subtitle offset of the two Subtitle tracks of a
// Playback session (SUB-11, SUB-13, SUB-28 to SUB-31).
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { srtFile } from "./testing/srt-file.ts";
import { activeTexts, withSession } from "./testing/tracks-harness.ts";
import { TRACKS } from "./testing/tracks.ts";

/**
 * A session with both tracks loaded, at 1.5 s of its video, where the Cue
 * "Hello" from 1 s to 2 s is active.
 */
async function withTracks() {
  const harness = await withSession();
  await harness.place(1).load(srtFile("en.srt"));
  await harness.place(2).load(srtFile("cs.srt"));
  harness.seekTo(1500);
  return harness;
}

describe("the Frame rate correction of a Subtitle track (SUB-28)", () => {
  it.each(TRACKS)(
    "is picked for Track $track and not for Track $other",
    async ({ track, other }) => {
      const harness = await withTracks();

      harness.place(track).setFrameRate("target", "25");

      expect(read(harness.track(track).frameRates)).toEqual({
        source: null,
        target: "25",
      });
      expect(read(harness.track(other).frameRates)).toEqual({
        source: null,
        target: null,
      });
    },
  );
});

describe("the Subtitle offset of a Subtitle track (SUB-31)", () => {
  it.each(TRACKS)(
    "is stepped for Track $track and not for Track $other",
    async ({ track, other }) => {
      const harness = await withTracks();
      /** The offsets of the stepped track and of the other one. */
      const offsets = () =>
        [track, other].map((n) => read(harness.track(n).offsetMs));

      harness.place(track).stepOffset(600);
      expect(offsets()).toEqual([600, 0]);
      expect(activeTexts(harness.track(track))).toEqual([]);
      expect(activeTexts(harness.track(other))).toEqual(["Hello"]);

      harness.place(track).stepOffset(-100);
      expect(offsets()).toEqual([500, 0]);
      expect(activeTexts(harness.track(track))).toEqual(["Hello"]);
    },
  );

  it.each(TRACKS)(
    "is set for Track $track and not for Track $other, and stepped from there",
    async ({ track, other }) => {
      const harness = await withTracks();
      /** The offsets of the set track and of the other one. */
      const offsets = () =>
        [track, other].map((n) => read(harness.track(n).offsetMs));

      harness.place(track).setOffset(23_250);
      expect(offsets()).toEqual([23_250, 0]);
      expect(activeTexts(harness.track(track))).toEqual([]);
      expect(activeTexts(harness.track(other))).toEqual(["Hello"]);

      harness.place(track).stepOffset(100);
      expect(offsets()).toEqual([23_350, 0]);
    },
  );

  // toBe tells 0 from -0.
  it.each([1300, -1300])("is reset to 0 from %s", async (ms) => {
    const harness = await withTracks();
    harness.place(1).stepOffset(ms);

    harness.place(1).resetOffset();

    expect(read(harness.track(1).offsetMs)).toBe(0);
    expect(activeTexts(harness.track(1))).toEqual(["Hello"]);
  });
});

describe("a change of the timing of a Subtitle track", () => {
  // The same objects, so no new parse made them.
  it("keeps the Cues of the track, which are not parsed again (SUB-11)", async () => {
    const harness = await withTracks();
    const [hello] = read(harness.track(1).activeCues);

    harness.place(1).stepOffset(100);
    harness.place(1).setFrameRate("source", "24");
    harness.place(1).setFrameRate("target", "25");

    expect(read(harness.track(1).activeCues)[0]).toBe(hello);
  });

  it("is not there for a new file in the same place (SUB-13)", async () => {
    const harness = await withTracks();
    harness.place(1).setFrameRate("source", "50");
    harness.place(1).setFrameRate("target", "25");
    harness.place(1).stepOffset(600);

    await harness.place(1).load(srtFile("replacing.srt"));

    const track = harness.track(1);
    expect(read(track.frameRates)).toEqual({ source: null, target: null });
    expect(read(track.offsetMs)).toBe(0);
    expect(activeTexts(track)).toEqual(["Hello"]);
  });

  it("does nothing while no file is loaded", async () => {
    const harness = await withSession();
    const place = harness.place(2);

    place.setFrameRate("source", "25");
    place.stepOffset(100);
    place.setOffset(23_000);
    place.resetOffset();

    expect(harness.trackOrNull(2)).toBeNull();
    await place.load(srtFile("cs.srt"));
    expect(read(harness.track(2).offsetMs)).toBe(0);
    expect(read(harness.track(2).frameRates).source).toBeNull();
  });
});
