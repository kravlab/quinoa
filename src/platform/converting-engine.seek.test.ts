// What the engine that converts shows and lets be heard at a position (D8). The clip has
// one colour per second, and a tone of 440 Hz that becomes 1760 Hz at 4 s.
import { describe, expect, it } from "vitest";
import { heardTone } from "./testing/heard-tone.ts";
import { colourAfter, untilShown } from "./testing/shown-colour.ts";
import { secondsOfLowTone } from "./testing/tone-change.ts";
import { oldVideoFixture } from "./testing/video-files.ts";
import {
  never,
  reach,
  startConvertingEngine,
} from "./testing/video-harness.ts";

/**
 * Seconds at which the tone changes in the file, as FFmpeg decodes it: the encoder that
 * made the clip has put its sound this much behind the change of the picture at 4 s.
 */
const TONE_CHANGE = 4.023;

/** Seconds; less than the delay of any encoder, which would show if it were not undone. */
const IN_STEP = 0.002;

/** An engine that has opened the clip and is shown, with its `<video>` element. */
async function startClock() {
  const { engine, container } = startConvertingEngine();
  engine.showIn(container);
  await engine.open(await oldVideoFixture("clock-xvid-mp3.avi"), never());
  return { engine, video: container.querySelector("video")! };
}

describe("a seek of ConvertingEngine", () => {
  it("shows the asked picture forward and backward", async () => {
    const { engine, video } = await startClock();
    const shown: string[] = [];

    // Just before and after a change of the colour, and far from any keyframe. The
    // first one comes before the conversion gets there. It then starts there, so the
    // ones before it are outside of what is converted as well.
    for (const ms of [5960, 6010, 2500, 980, 7900, 0]) {
      shown.push(await colourAfter(video, () => engine.seekTo(ms)));
    }

    expect(shown).toEqual(["cyan", "white", "blue", "red", "black", "red"]);
  });

  // A stretch that starts within the first second is one that Chrome also shows for an
  // earlier position: the picture of 0.5 s would stay after a move back to 0.
  it("converts from the very beginning within the first second", async () => {
    const { engine, video } = await startClock();
    await untilShown(video, () => engine.seekTo(5000));

    await untilShown(video, () => engine.seekTo(500));

    expect(video.buffered.start(0)).toBe(0);
  });

  it.each([
    [1000, 440],
    [6000, 1760],
  ])("lets the sound of %i ms be heard", async (ms, tone) => {
    const { engine, video } = await startClock();

    engine.seekTo(ms);
    await engine.play();
    await reach(engine, ({ timeMs }) => timeMs > ms + 100);

    expect(await heardTone(video)).toBe(tone);
  });

  it("keeps sound and picture in step after every seek", async () => {
    const { engine, video } = await startClock();
    /** The colour that is shown once the engine has moved to `ms`. */
    const colourAt = (ms: number) =>
      colourAfter(video, () => engine.seekTo(ms));

    // Each is before what was converted for the one before, so it is converted anew.
    for (const start of [3.7, 3.4, 3.1]) {
      engine.seekTo(start * 1000);
      const low = await secondsOfLowTone(video, () => engine.play());
      engine.pause();
      expect(start + low - TONE_CHANGE).toBeLessThan(IN_STEP);
      expect(start + low - TONE_CHANGE).toBeGreaterThan(-IN_STEP);
      expect(await colourAt(3980)).toBe("yellow");
      expect(await colourAt(4000)).toBe("magenta");
    }
  });
});
