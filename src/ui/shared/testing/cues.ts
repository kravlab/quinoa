// What the tests of the UI read off the subtitle layer on the screen.
import { page } from "vitest/browser";

/**
 * The blocks of the Cues on the screen, in the order of the document. It throws
 * while there is no layer, which `expect.poll` retries.
 */
export const cueBlocks = () => [
  ...page.getByTestId("subtitles").element().querySelectorAll("p"),
];

/** The texts of the Cues on the screen, in the order of the document. */
export const cueTexts = () => cueBlocks().map((block) => block.textContent);

/**
 * Where the first Cue of the document, the lowest on the screen, ends, from the
 * top of the window.
 */
export const bottomOfText = () =>
  cueBlocks()[0]!.getBoundingClientRect().bottom;
