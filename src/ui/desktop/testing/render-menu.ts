// The desktop UI that the tests of the Subtitles menu start from.
import { expect } from "vitest";

import type { TrackNumber } from "../../../core/subtitles/track-number.ts";
import { srtFile } from "../../../core/testing/srt-file.ts";
import {
  rowButton,
  subtitlesButton,
  subtitlesMenu,
} from "../../shared/testing/subtitles-menu.ts";
import { renderPlayer } from "./render-desktop.ts";

/** The desktop UI with a video open and the Subtitles menu on the screen. */
export async function renderMenu() {
  const harness = await renderPlayer();
  await subtitlesButton.click();
  await expect.element(subtitlesMenu).toBeVisible();
  return harness;
}

/** The desktop UI with the menu open and a file loaded as each track. */
export async function renderMenuWithTracks() {
  const harness = await renderMenu();
  await harness.pickFile(1, srtFile("one.srt"));
  await harness.pickFile(2, srtFile("two.srt"));
  await expect.element(rowButton(2, "Unload")).toBeVisible();
  return harness;
}

/** The desktop UI with the menu open and a UTF-8 file loaded as `track`. */
export async function renderLoaded(track: TrackNumber) {
  const harness = await renderPlayer();
  await harness.pickFile(track, srtFile("a.srt"));
  await subtitlesButton.click();
  await expect.element(subtitlesMenu).toBeVisible();
  return harness;
}
