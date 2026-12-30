// What the tests of subtitles give the app to read and measure on the screen.
import type { Locator } from "@playwright/test";

import { srtText } from "../../src/core/testing/srt-text.ts";

/** A Cue of a test: its start and end in seconds, and its text. */
export type TestCue = readonly [start: number, end: number, text: string];

/** An SRT text of these Cues. */
export const srt = (...cues: readonly TestCue[]) =>
  srtText(
    cues.map(([start, end, text]) => ({
      startMs: Math.round(start * 1000),
      endMs: Math.round(end * 1000),
      text,
    })),
  );

/** Where an element is in the window. */
export async function boxOf(element: Locator) {
  const box = await element.boundingBox();
  if (!box) throw new Error("The element is not on the page.");
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
}
