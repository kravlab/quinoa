// Quinoa's own subtitle layer with both tracks: what it draws of Track 2 beside
// Track 1, and where (SUB-27, SUB-34, SUB-35, SUB-36, SUB-41).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-svelte";

import type { PictureSize } from "../../core/player-engine.ts";
import { AppHarness } from "../../core/testing/app-harness.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { srtText, type SrtCue } from "../../core/testing/srt-text.ts";
import SubtitleLayer from "./SubtitleLayer.svelte";
import { cuesOf } from "./testing/cues.ts";

const track1 = cuesOf(1);
const track2 = cuesOf(2);

/** A Cue from `startMs` to `endMs`. */
const cue = (startMs: number, endMs: number, text: string): SrtCue => ({
  startMs,
  endMs,
  text,
});

/**
 * The layer over a video whose tracks hold these Cues, at 1.5 s of it; its
 * picture is 1920 by 1080 unless another size is given.
 */
async function renderTracks(
  one: SrtCue[],
  two: SrtCue[],
  pictureSize?: PictureSize,
) {
  const harness = new AppHarness();
  if (pictureSize) harness.nextOpen({ durationMs: 10_000, pictureSize });
  await harness.open("a.mp4", srtFile("a.srt", srtText(one)));
  await harness.pickFile(2, srtFile("b.srt", srtText(two)));
  const playbackSession = harness.playbackSession!;
  const screen = await render(SubtitleLayer, {
    playbackSession,
    commands: harness.app.commands,
  });
  harness.engine.seekTo(1_500);
  return { harness, screen };
}

describe("both tracks", () => {
  it("are on the screen at once, each with its own Cues in its own timing", async () => {
    const { harness } = await renderTracks(
      [cue(1_000, 2_000, "Hello"), cue(3_000, 4_000, "World")],
      [cue(1_000, 3_500, "Ahoj")],
    );

    await expect.poll(track1.texts).toEqual(["Hello"]);
    await expect.poll(track2.texts).toEqual(["Ahoj"]);

    harness.engine.seekTo(2_500);
    await expect.poll(track1.texts).toEqual([]);
    expect(track2.texts()).toEqual(["Ahoj"]);

    harness.engine.seekTo(3_700);
    await expect.poll(track1.texts).toEqual(["World"]);
    expect(track2.texts()).toEqual([]);
  });

  it.each([
    [1, track1, track2],
    [2, track2, track1],
  ] as const)(
    "shows nothing of a hidden Track %i, which comes back with its Cue of now (SUB-27, SUB-34)",
    async (number, hidden, other) => {
      const cues = [cue(1_000, 2_000, "before"), cue(3_000, 4_000, "after")];
      const { harness } = await renderTracks(cues, cues);
      await expect.poll(hidden.texts).toEqual(["before"]);
      /** Hides or shows the Track by the command. */
      const toggle = () =>
        harness.app.commands.run({
          id: "sub.toggle-visible",
          args: { track: number },
        });

      toggle();
      await expect.poll(hidden.texts).toEqual([]);
      expect(other.texts()).toEqual(["before"]);
      harness.engine.seekTo(3_500);
      await expect.poll(other.texts).toEqual(["after"]);
      expect(hidden.texts()).toEqual([]);

      toggle();
      await expect.poll(hidden.texts).toEqual(["after"]);
      expect(other.texts()).toEqual(["after"]);
    },
  );

  // The picture is 800 by 450 px: 5 % of its height is 22.5 px.
  it("have each its own font size, which a change shows at once (SUB-36)", async () => {
    await page.viewport(800, 450);
    const cues = [cue(1_000, 2_000, "Hello")];
    const { harness } = await renderTracks(cues, cues);
    await expect.poll(track2.texts).toEqual(["Hello"]);
    /** The font sizes of the Cues of Track 1 and Track 2 on the screen, in px. */
    const fontSizes = () =>
      [track1, track2].map((track) =>
        parseFloat(getComputedStyle(track.blocks()[0]!).fontSize),
      );
    /** Sets the font size of one Track by the command. */
    const set = (track: 1 | 2, percent: number) =>
      harness.app.commands.run({
        id: "sub.set-font-size",
        args: { track, percent },
      });
    expect(fontSizes()).toEqual([22.5, 22.5]);

    set(2, 10);
    await expect.poll(fontSizes).toEqual([22.5, 45]);

    set(1, 2);
    await expect.poll(fontSizes).toEqual([9, 45]);
  });

  it("leave only Track 1 once Track 2 is unloaded", async () => {
    const cues = [cue(1_000, 2_000, "Hello")];
    const { harness } = await renderTracks(cues, cues);
    await expect.poll(track2.texts).toEqual(["Hello"]);

    harness.app.commands.run({ id: "sub.unload", args: { track: 2 } });

    await expect.element(page.getByTestId("track-2")).not.toBeInTheDocument();
    expect(track1.texts()).toEqual(["Hello"]);
  });
});

// The picture is 800 by 450 px with bars of 125 px above and below: by itself
// Track 1 ends 147.5 px above the area's bottom edge, and Track 2 begins
// 147.5 px below its top edge.
describe("the covers of the video area", () => {
  // A cover counts from the area's edge, and the outline of 1.8 px around the
  // letters clears it too.
  it("move each its own track only: Track 2 from the top, Track 1 from the bottom (ERR-8, PLAY-11)", async () => {
    await page.viewport(800, 700);
    const cues = [cue(1_000, 2_000, "Hello")];
    const { screen } = await renderTracks(cues, cues);
    await expect.poll(track2.texts).toEqual(["Hello"]);
    /** The bottom of Track 1 and the top of Track 2 on the screen. */
    const places = () => [track1.bottom(), track2.top()];

    await screen.rerender({ coveredTop: 100 });
    expect(places()).toEqual([552.5, 147.5]);

    await screen.rerender({ coveredTop: 200 });
    expect(track2.top()).toBeCloseTo(201.8, 0);
    expect(track1.bottom()).toBe(552.5);

    await screen.rerender({ coveredTop: 0, coveredBottom: 200 });
    expect(track1.bottom()).toBeCloseTo(498.2, 0);
    expect(track2.top()).toBe(147.5);

    await screen.rerender({ coveredBottom: 0 });
    expect(places()).toEqual([552.5, 147.5]);
  });
});

/** The sides of the lines of the first Cue of Track 2. */
function sidesOfTrack2(): { left: number; right: number } {
  const range = document.createRange();
  range.selectNodeContents(track2.blocks()[0]!);
  const boxes = [...range.getClientRects()];
  return {
    left: Math.min(...boxes.map((box) => box.left)),
    right: Math.max(...boxes.map((box) => box.right)),
  };
}

describe("the place of Track 2", () => {
  // It is 5 % of the picture below the picture's top edge, and lines of nine
  // tenths of its width are centred on it: a 16:9 picture of 800 by 450 px with
  // bars of 125 px above and below, and a 4:3 one of 800 by 600 px with bars of
  // 200 px at the sides.
  it.each([
    ["above and below", [800, 700], [1920, 1080], 147.5, [40, 760]],
    ["at its sides", [1_200, 600], [640, 480], 30, [240, 960]],
  ] as const)(
    "is at the top of the picture, with bars %s (SUB-34, SUB-41)",
    async (
      _bars,
      [windowWidth, windowHeight],
      [width, height],
      top,
      [from, to],
    ) => {
      await page.viewport(windowWidth, windowHeight);
      const text = "word ".repeat(60).trim();
      await renderTracks([], [cue(1_000, 2_000, text)], { width, height });
      await expect.poll(track2.texts).toEqual([text]);

      expect(track2.top()).toBeCloseTo(top, 0);
      const { left, right } = sidesOfTrack2();
      expect(left).toBeGreaterThanOrEqual(from);
      expect(right).toBeLessThanOrEqual(to);
      expect((left + right) / 2).toBeCloseTo((from + to) / 2, -1);
    },
  );

  it("has its Cues stacked in model order from the top down, which move up as they end (SUB-35)", async () => {
    const { harness } = await renderTracks(
      [],
      [
        cue(1_000, 2_000, "first"),
        cue(1_000, 5_000, "second"),
        cue(1_000, 5_000, "third"),
      ],
    );
    await expect.poll(track2.texts).toEqual(["first", "second", "third"]);
    const [first, second, third] = track2
      .blocks()
      .map((block) => block.getBoundingClientRect());
    expect(second!.top).toBeGreaterThanOrEqual(first!.bottom);
    expect(third!.top).toBeGreaterThanOrEqual(second!.bottom);

    harness.engine.seekTo(3_000);

    await expect.poll(track2.texts).toEqual(["second", "third"]);
    expect(track2.top()).toBe(first!.top);
  });
});
