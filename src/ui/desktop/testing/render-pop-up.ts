// The desktop UI that the tests of the Translation pop-up start from.
import { expect } from "vitest";
import { page } from "vitest/browser";

import {
  clickText,
  connected,
  heldDictionaries,
  longArticle,
  showCues,
  tabPanel,
} from "../../shared/testing/translation-pop-up.ts";
import { renderPlayer } from "./render-desktop.ts";

/**
 * The desktop UI in a window of 800 by 450 px, over a video of 100 s paused at
 * 2 s, whose tracks show Cues with these texts.
 */
export async function renderWithCues(
  texts?: Parameters<typeof showCues>[1],
  wiring?: Parameters<typeof renderPlayer>[1],
) {
  await page.viewport(800, 450);
  const harness = await renderPlayer(100_000, wiring);
  await showCues(harness, texts);
  return harness;
}

/** `renderWithCues` with the dictionary "English": a long article for "panic". */
export const renderWithLongArticle = (
  texts?: Parameters<typeof renderWithCues>[0],
) => renderWithCues(texts, connected(longArticle()));

/** The desktop UI with "panic" clicked and the dictionaries of `heldDictionaries`. */
export async function withHeldLookups() {
  const dictionaries = heldDictionaries();
  await renderWithCues({}, { translationSourceTypes: [dictionaries.type] });
  await clickText("panic");
  await expect.element(tabPanel).toHaveAccessibleName("English");
  return dictionaries;
}
