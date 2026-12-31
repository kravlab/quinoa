// How the tests of the UI find the Subtitles menu and what is in it.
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

/** A setting of a track whose value can be typed (PLAY-13). */
export type TypedSetting = "Subtitle offset" | "Font size";

/** The shown value of a setting in the row of one track, which opens its field. */
export const valueButton = (track: TrackNumber, setting: TypedSetting) =>
  trackRow(track).getByRole("button", { name: new RegExp(`^${setting}: `) });

/** The open field of a setting in the row of one track. */
export const valueField = (track: TrackNumber, setting: TypedSetting) =>
  trackRow(track).getByRole("textbox", { name: setting, exact: true });

/** The text that is selected in the open field of a setting. */
export function selectedIn(track: TrackNumber, setting: TypedSetting): string {
  const field = valueField(track, setting).element() as HTMLInputElement;
  return field.value.slice(field.selectionStart!, field.selectionEnd!);
}
