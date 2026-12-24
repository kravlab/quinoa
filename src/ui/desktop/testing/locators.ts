// How the tests of the desktop UI find its controls.
import { page } from "vitest/browser";

/** The button with exactly this accessible name. */
export const button = (name: string) =>
  page.getByRole("button", { name, exact: true });

/** The outline of the icon that the button with this name shows. */
export const outlineOf = (name: string) =>
  button(name).element().querySelector("path")?.getAttribute("d");
