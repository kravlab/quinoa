// What the tests of the UI read off the subtitle layer on the screen.
import { page } from "vitest/browser";

import type { TrackNumber } from "../../../core/subtitles/track-number.ts";

/**
 * The Cues on the screen of one track, or of the whole layer without a number.
 * Each of its functions throws while there is no layer, which `expect.poll`
 * retries.
 */
export function cuesOf(track?: TrackNumber) {
  const selector = track ? `[data-testid=track-${track}] p` : "p";
  /** The blocks of the Cues, in the order of the document. */
  const blocks = () => [
    ...page
      .getByTestId("subtitles")
      .element()
      .querySelectorAll<HTMLParagraphElement>(selector),
  ];
  return {
    blocks,
    /** The texts of the Cues, in the order of the document. */
    texts: () => blocks().map((block) => block.textContent),
    /** Where the first Cue of the document begins, from the top of the window. */
    top: () => blocks()[0]!.getBoundingClientRect().top,
    /** Where the first Cue of the document ends, from the top of the window. */
    bottom: () => blocks()[0]!.getBoundingClientRect().bottom,
  };
}

/** The same for every Cue on the screen, whatever track it is of. */
export const {
  blocks: cueBlocks,
  texts: cueTexts,
  bottom: bottomOfText,
} = cuesOf();
