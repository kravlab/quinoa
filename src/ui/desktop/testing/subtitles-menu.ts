// How the tests of the desktop UI open the Subtitles menu, and find it and what
// is in it.
import { expect } from "vitest";
import { page } from "vitest/browser";

import type { TrackNumber } from "../../../core/subtitles/track-number.ts";
import { srtFile } from "../../../core/testing/srt-file.ts";
import { renderPlayer } from "./render-desktop.ts";

/** The button of the control panel that opens the menu. */
export const subtitlesButton = page.getByRole("button", {
  name: "Subtitles",
  exact: true,
});

/** The open menu. */
export const subtitlesMenu = page.getByRole("dialog", { name: "Subtitles" });

/** The desktop UI with a video open and the Subtitles menu on the screen. */
export async function renderMenu() {
  const harness = await renderPlayer();
  await subtitlesButton.click();
  await expect.element(subtitlesMenu).toBeVisible();
  return harness;
}

/** Each track with the one that must stay as it is. */
export const TRACKS = [
  { track: 1, other: 2 },
  { track: 2, other: 1 },
] as const;

/** The desktop UI with the menu open and a file loaded as each track. */
export async function renderMenuWithTracks() {
  const harness = await renderMenu();
  await harness.pickFile(1, srtFile("one.srt"));
  await harness.pickFile(2, srtFile("two.srt"));
  await expect.element(rowButton(2, "Unload")).toBeVisible();
  return harness;
}

/** The row of one track in the open menu. */
export const trackRow = (track: TrackNumber) =>
  subtitlesMenu.getByRole("group", { name: `Track ${track}`, exact: true });

/** The button with exactly this name in the row of one track. */
export const rowButton = (track: TrackNumber, name: string) =>
  trackRow(track).getByRole("button", { name, exact: true });

/** The names of the buttons in the row of one track, in their order. */
export const rowButtons = (track: TrackNumber) =>
  trackRow(track)
    .getByRole("button")
    .elements()
    .map((each) => each.getAttribute("aria-label") ?? each.textContent.trim());
