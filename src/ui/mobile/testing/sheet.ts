// How the tests of the mobile UI open the Translation pop-up, which is a bottom
// sheet there, and swipe it.
import { expect } from "vitest";
import { page } from "vitest/browser";

import { pass } from "../../shared/testing/hiding-panel.ts";
import { measured } from "../../shared/testing/looks.ts";
import {
  clickText,
  connected,
  longArticle,
  popUpBox,
  popUpWord,
  showCues,
  tabPanel,
} from "../../shared/testing/translation-pop-up.ts";
import { renderPlayer } from "./render-mobile.ts";
import { move, SLOP_PX, touch } from "./touch.ts";

/** How a test may change the texts of the Cues, the app and the screen. */
interface Given {
  readonly texts?: Parameters<typeof showCues>[1];
  readonly wiring?: Parameters<typeof renderPlayer>[1];
  readonly screen?: readonly [width: number, height: number];
  /** Whether the video plays. */
  readonly playing?: boolean;
}

/**
 * The mobile UI over a video of 100 s at 2 s, paused unless `playing`, whose tracks
 * show Cues; the phone is upright unless `screen` says otherwise.
 */
export async function renderWithCues({
  texts,
  wiring,
  screen: [width, height] = [360, 740],
  playing = false,
}: Given = {}) {
  await page.viewport(width, height);
  const harness = await renderPlayer(100_000, wiring);
  await showCues(harness, texts);
  if (playing) await harness.engine.play();
  return harness;
}

/** Taps "panic" and waits until the subtitles have made room for the sheet. */
export async function openSheet(): Promise<void> {
  await clickText("panic");
  await expect.element(popUpWord).toHaveTextContent("panic");
  await measured();
}

/** `openSheet` with the dictionary of `longArticle`, up to its article. */
export async function openArticle(): Promise<void> {
  await openSheet();
  await expect.element(tabPanel).toMatchTextContent("a line");
  await measured();
}

/** `renderWithCues` with the sheet for "panic" open. */
export async function renderSheet(given?: Given) {
  const harness = await renderWithCues(given);
  await openSheet();
  return harness;
}

/** `renderSheet` with the dictionary "English": a long article for "panic". */
export async function renderLongArticle(given?: Omit<Given, "wiring">) {
  const harness = await renderWithCues({
    ...given,
    wiring: connected(longArticle()),
  });
  await openArticle();
  return harness;
}

/** How far the sheet is from its place, down. */
export const offset = () => Math.round(popUpBox().bottom) - innerHeight;

/** Moves a finger that lands on `target` down until the sheet is `px` lower. */
export async function swipeDown(
  px: number,
  target: Element = popUpWord.element(),
): Promise<void> {
  await touch(target);
  await move({ y: SLOP_PX });
  // Slowly: a fast finger flicks.
  await pass(1_000);
  await move({ y: px });
  await pass(1_000);
}

/** Has every transition reach its end, which takes no part in the fake time. */
export function endTransitions(): void {
  for (const each of document.getAnimations()) each.finish();
}
