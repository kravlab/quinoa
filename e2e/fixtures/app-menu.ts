// How the tests use the app menu and Settings, which both UIs have (UI-9).
import type { Page } from "@playwright/test";

import type { UiKind } from "../../src/core/ui-choice.ts";
import { expect } from "./test.ts";

/** The open app menu. */
export const appMenu = (page: Page) =>
  page.getByRole("menu", { name: "App menu" });

/** The item of the open app menu with exactly this name. */
export const appMenuItem = (page: Page, name: string) =>
  appMenu(page).getByRole("menuitem", { name, exact: true });

/** Opens the app menu with its button, of the control panel or the empty area. */
export const openAppMenu = (page: Page) =>
  page.getByRole("button", { name: "App menu", exact: true }).click();

/** Opens the app menu and chooses the item with exactly this name. */
export async function chooseInAppMenu(page: Page, name: string) {
  await openAppMenu(page);
  await appMenuItem(page, name).click();
}

/** Demands that the page runs this UI, which names itself. */
export const expectUi = (page: Page, ui: UiKind) =>
  expect(page.getByRole("main")).toHaveAttribute("data-ui", ui);

/** Opens Settings and makes a UI choice, which applies at the next start (UI-3). */
export async function chooseUi(
  page: Page,
  choice: "Auto" | "Desktop" | "Mobile",
) {
  await chooseInAppMenu(page, "Settings");
  const button = page
    .getByRole("group", { name: "Interface" })
    .getByRole("button", { name: choice, exact: true });
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
}
