// What the tests about the Words of the subtitle layer share: the layer over a
// video with Cues, and the pointer on their text.
import { expect } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-svelte";

import type { TrackNumber } from "../../../core/subtitles/track-number.ts";
import { AppHarness } from "../../../core/testing/app-harness.ts";
import { srtFile } from "../../../core/testing/srt-file.ts";
import { srtText } from "../../../core/testing/srt-text.ts";
import SubtitleLayer from "../SubtitleLayer.svelte";
import { cuesOf } from "./cues.ts";

/** Cues with these texts, all active from 1 s to 2 s. */
const cuesWith = (texts: string[]) =>
  srtText(texts.map((text) => ({ startMs: 1_000, endMs: 2_000, text })));

/** The element of the layer on the screen. */
export const layer = () => page.getByTestId("subtitles").element();

/**
 * The options that put the pointer on this point of the window, whatever is
 * there: the layer fills the window from its top left corner.
 */
export const at = (position: { x: number; y: number }) => ({
  position,
  force: true,
});

/** Takes the pointer off every Word, to the corner of the window. */
export const park = () => userEvent.hover(layer(), at({ x: 1, y: 1 }));

/** The layer over a video whose tracks hold Cues with these texts, at 1.5 s. */
export async function renderLayer(one: string[], two: string[] = []) {
  await page.viewport(800, 450);
  const harness = new AppHarness();
  await harness.open("a.mp4", srtFile("a.srt", cuesWith(one)));
  if (two.length > 0) {
    await harness.pickFile(2, srtFile("b.srt", cuesWith(two)));
  }
  const playbackSession = harness.playbackSession!;
  await render(SubtitleLayer, {
    playbackSession,
    commands: harness.app.commands,
  });
  harness.engine.seekTo(1_500);
  await expect.poll(cuesOf(1).texts).toHaveLength(one.length);
  await expect.poll(cuesOf(2).texts).toHaveLength(two.length);
  // The pointer stays where an earlier test has left it.
  await park();
  return harness;
}

/**
 * The middle of the `nth` occurrence (from 0) of `text` in the Cues of `track`,
 * within one run of one style.
 */
export function middleOf(text: string, track: TrackNumber = 1, nth = 0) {
  const occurrences = cuesOf(track)
    .blocks()
    .flatMap((block) => {
      const ranges: Range[] = [];
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const { data } = node as Text;
        for (
          let start = data.indexOf(text);
          start >= 0;
          start = data.indexOf(text, start + 1)
        ) {
          const range = document.createRange();
          range.setStart(node, start);
          range.setEnd(node, start + text.length);
          ranges.push(range);
        }
      }
      return ranges;
    });
  const { x, y, width, height } = occurrences[nth]!.getBoundingClientRect();
  return { x: x + width / 2, y: y + height / 2 };
}
