// How the tests of the UI find the app menu and what is in it.
import { page } from "vitest/browser";

/** The button that opens the app menu. */
export const appMenuButton = page.getByRole("button", {
  name: "App menu",
  exact: true,
});

/** The open app menu. */
export const appMenu = page.getByRole("menu", { name: "App menu" });

/** The item of the open app menu with exactly this name. */
export const appMenuItem = (name: string) =>
  appMenu.getByRole("menuitem", { name, exact: true });

/** The names of the items of the open app menu, in their order. */
export const appMenuItems = () =>
  appMenu
    .getByRole("menuitem")
    .elements()
    .map((each) => each.textContent.trim());
