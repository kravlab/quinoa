// What a Playback session says about a change just made, as a typed code with
// parameters (SUB-37, SUB-42, ARCH-8).
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { srtFile } from "./testing/srt-file.ts";
import { withSession } from "./testing/tracks-harness.ts";

/** A session with both tracks loaded, and every message told from then on. */
async function withTracks() {
  const harness = await withSession();
  await harness.place(1).load(srtFile("en.srt"));
  await harness.place(2).load(srtFile("cs.srt"));
  const told: unknown[] = [];
  harness.session.feedback.subscribe((feedback) => told.push(feedback));
  // What is there on subscribing: nothing has been said yet.
  expect(told.splice(0)).toEqual([null]);
  return { harness, told };
}

/** The message about a new Subtitle offset of a track. */
const offsetChanged = (track: 1 | 2, offsetMs: number) => ({
  code: "sub.offset-changed",
  params: { track, offsetMs },
});

describe("the feedback about a Subtitle offset (SUB-37)", () => {
  it.each([1, 2] as const)(
    "gives the offset of Track %s after each step",
    async (track) => {
      const { harness, told } = await withTracks();

      harness.place(track).stepOffset(100);
      harness.place(track).stepOffset(-200);

      expect(told).toEqual([
        offsetChanged(track, 100),
        offsetChanged(track, -100),
      ]);
    },
  );

  it("gives an offset that is set, and nothing for the one there is", async () => {
    const { harness, told } = await withTracks();

    harness.place(2).setOffset(23_250);
    harness.place(2).setOffset(23_250);

    expect(told).toEqual([offsetChanged(2, 23_250)]);
  });

  it("is given by a reset to 0", async () => {
    const { harness, told } = await withTracks();
    harness.place(1).stepOffset(300);
    told.length = 0;

    harness.place(1).resetOffset();

    expect(told).toEqual([offsetChanged(1, 0)]);
  });

  it("is not given by a reset of an offset of 0, nor by a step of 0", async () => {
    const { harness, told } = await withTracks();

    harness.place(1).resetOffset();
    harness.place(1).stepOffset(0);

    expect(told).toEqual([]);
  });
});

/** The message about new frame rates of a track. */
const frameRateChanged = (
  track: 1 | 2,
  source: string | null,
  target: string | null,
) => ({
  code: "sub.frame-rate-changed",
  params: { track, source, target },
});

describe("the feedback about a Frame rate correction (SUB-37)", () => {
  it.each([1, 2] as const)(
    "gives both frame rates of Track %s, also while one is not set",
    async (track) => {
      const { harness, told } = await withTracks();

      harness.place(track).setFrameRate("source", "23.976");
      harness.place(track).setFrameRate("target", "25");
      harness.place(track).setFrameRate("source", null);

      expect(told).toEqual([
        frameRateChanged(track, "23.976", null),
        frameRateChanged(track, "23.976", "25"),
        frameRateChanged(track, null, "25"),
      ]);
    },
  );

  it("is not given when the frame rate set already is picked", async () => {
    const { harness, told } = await withTracks();
    harness.place(1).setFrameRate("source", "25");
    told.length = 0;

    harness.place(1).setFrameRate("source", "25");
    harness.place(1).setFrameRate("target", null);

    expect(told).toEqual([]);
  });
});

describe("a feedback message", () => {
  it("is told once the change shows in the Active Cues (SUB-37)", async () => {
    const { harness } = await withTracks();
    harness.seekTo(1500);
    const activeWhenTold: number[] = [];
    harness.session.feedback.subscribe((feedback) => {
      if (feedback) {
        activeWhenTold.push(read(harness.track(1).activeCues).length);
      }
    });

    // Out of the Cue of 1 s to 2 s, and back into it at twice its times.
    harness.place(1).stepOffset(600);
    harness.place(1).resetOffset();
    harness.place(1).setFrameRate("source", "50");
    harness.place(1).setFrameRate("target", "25");

    expect(activeWhenTold).toEqual([0, 1, 1, 0]);
  });

  // A new object, or a store would not pass it on (SUB-42).
  it("is told again when it equals the one before", async () => {
    const { harness, told } = await withTracks();
    harness.place(1).stepOffset(100);

    await harness.place(1).load(srtFile("replacing.srt"));
    harness.place(1).stepOffset(100);

    expect(told).toEqual([offsetChanged(1, 100), offsetChanged(1, 100)]);
  });

  it("is not given by loading, unloading or a track that is not there", async () => {
    const { harness, told } = await withTracks();
    harness.place(1).stepOffset(100);
    told.length = 0;

    await harness.place(1).load(srtFile("replacing.srt"));
    harness.place(1).unload();
    harness.place(1).stepOffset(100);
    harness.place(1).resetOffset();
    harness.place(1).setFrameRate("source", "25");

    expect(told).toEqual([]);
  });
});
