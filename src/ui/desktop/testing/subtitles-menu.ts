// How the tests of the desktop UI find the Subtitles menu and what is in it.
import { page } from "vitest/browser";

import type { TrackNumber } from "../../../core/subtitles/track-number.ts";

/** The button of the control panel that opens the menu. */
export const subtitlesButton = page.getByRole("button", {
  name: "Subtitles",
  exact: true,
});

/** The open menu. */
export const subtitlesMenu = page.getByRole("dialog", { name: "Subtitles" });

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
