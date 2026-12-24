// How the tests of the desktop UI find its controls.
import { page } from "vitest/browser";

/** The button with exactly this accessible name. */
export const button = (name: string) =>
  page.getByRole("button", { name, exact: true });

/** The outline of the icon that the button with this name shows. */
export const outlineOf = (name: string) =>
  button(name).element().querySelector("path")?.getAttribute("d");

/** The panel, which is what holds the time slider. */
export function panelElement(): Element {
  const slider = page.getByRole("slider", { name: "Playback position" });
  const panel = slider.element().parentElement;
  if (!panel) throw new Error("The time slider stands alone.");
  return panel;
}
