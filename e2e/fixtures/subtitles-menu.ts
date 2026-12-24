// What the tests do with the Subtitles menu and read of its two tracks.
import type { Page } from "@playwright/test";

import type { TestFile } from "./file-dialog.ts";
import { openVideo } from "./player.ts";
import { expect } from "./test.ts";

/** The row of one track in the open Subtitles menu. */
export const trackRow = (page: Page, track: 1 | 2) =>
  page
    .getByRole("dialog", { name: "Subtitles" })
    .getByRole("group", { name: `Track ${track}`, exact: true });

/** The button with exactly this name in the row of one track. */
export const rowButton = (page: Page, track: 1 | 2, name: string) =>
  trackRow(page, track).getByRole("button", { name, exact: true });

/** The Cues of one track on the screen, one element for each. */
export const cuesOf = (page: Page, track: 1 | 2) =>
  page.getByTestId(`track-${track}`).locator("p");

/** Opens the Subtitles menu with its button of the control panel. */
export const openMenu = (page: Page) =>
  page.getByRole("button", { name: "Subtitles", exact: true }).click();

/**
 * Opens the video with `track1`, a file of its name, as Track 1, and waits for
 * the track: the player is shown before the file is read, and until then a key
 * or a button that acts on the track does nothing.
 */
export async function openWithTrack1(page: Page, track1: TestFile) {
  const dialog = await openVideo(page, "timecode.mp4", track1);
  await expect(page.getByTestId("track-1")).toBeAttached();
  return dialog;
}

/**
 * Opens the video with `track1` as `openWithTrack1` does, then picks `track2`
 * for Track 2 in the Subtitles menu, which stays open.
 */
export async function openTracks(
  page: Page,
  track1: TestFile,
  track2: TestFile,
) {
  const dialog = await openWithTrack1(page, track1);
  await openMenu(page);
  await dialog.willPick(track2);
  await rowButton(page, 2, "Pick file").click();
  await expect(rowButton(page, 2, "Unload")).toBeVisible();
  return dialog;
}
