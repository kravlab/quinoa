// The desktop UI that the tests of the Encoding list start from.
import { expect } from "vitest";

import type { TrackNumber } from "../../../core/subtitles/track-number.ts";
import { srtFile } from "../../../core/testing/srt-file.ts";
import { encodingButton, encodingList } from "./encoding.ts";
import { renderPlayer } from "./render-desktop.ts";
import { subtitlesButton, subtitlesMenu } from "./subtitles-menu.ts";

/** The desktop UI with the menu open and a UTF-8 file loaded as `track`. */
export async function renderLoaded(track: TrackNumber) {
  const harness = await renderPlayer();
  await harness.pickFile(track, srtFile("a.srt"));
  await subtitlesButton.click();
  await expect.element(subtitlesMenu).toBeVisible();
  return harness;
}

/** Opens the Encoding list of a track of the open menu. */
export async function openList(track: TrackNumber): Promise<void> {
  await encodingButton(track).click();
  await expect.element(encodingList(track)).toBeVisible();
}
