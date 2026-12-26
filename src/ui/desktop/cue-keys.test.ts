// The keys and the panel buttons of Cue navigation in the running desktop UI
// (PLAY-7, PLAY-9, Appendix B). Which Cue each move reaches is tested in core.
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import type { AppHarness } from "../../core/testing/app-harness.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { button } from "../shared/testing/locators.ts";
import { renderPlayer } from "./testing/render-desktop.ts";

/** Cues from 1 s, 3 s and 5 s, each 1 s long. */
const CUES = `1
00:00:01,000 --> 00:00:02,000
One

2
00:00:03,000 --> 00:00:04,000
Two

3
00:00:05,000 --> 00:00:06,000
Three
`;

/** The desktop UI with a 10 s video open and the Cues loaded as Track 1. */
async function renderCues() {
  const harness = await renderPlayer();
  await harness.pickFile(1, srtFile("cues.srt", CUES));
  return harness;
}

/** The time of the video of the app. */
const timeOf = (harness: AppHarness) => read(harness.engine.playback).timeMs;

describe("the Cue keys", () => {
  it("Right goes on to the next Cue", async () => {
    const harness = await renderCues();

    await userEvent.keyboard("[ArrowRight]");

    expect(timeOf(harness)).toBe(1001);
  });

  it("Left goes back to the previous Cue", async () => {
    const harness = await renderCues();
    harness.engine.seekTo(5500);

    await userEvent.keyboard("[ArrowLeft]");

    expect(timeOf(harness)).toBe(3001);
  });

  it("Right, held, goes on through the Cues with every repeat", async () => {
    const harness = await renderCues();

    // Down three times, of which the last two are repeats.
    await userEvent.keyboard("[ArrowRight>3/]");

    expect(timeOf(harness)).toBe(5001);
  });

  it("Backspace goes back to the start of the current Cue", async () => {
    const harness = await renderCues();
    harness.engine.seekTo(3500);

    await userEvent.keyboard("[Backspace]");

    expect(timeOf(harness)).toBe(3001);
  });
});

describe("the Cue buttons", () => {
  it("Previous cue goes back to the previous Cue", async () => {
    const harness = await renderCues();
    harness.engine.seekTo(5500);

    await button("Previous cue").click();

    expect(timeOf(harness)).toBe(3001);
  });

  it("Next cue goes on to the next Cue", async () => {
    const harness = await renderCues();
    harness.engine.seekTo(1500);

    await button("Next cue").click();

    expect(timeOf(harness)).toBe(3001);
  });

  it("Start of current cue goes back to the start of the current Cue", async () => {
    const harness = await renderCues();
    harness.engine.seekTo(3500);

    await button("Start of current cue").click();

    expect(timeOf(harness)).toBe(3001);
  });
});
