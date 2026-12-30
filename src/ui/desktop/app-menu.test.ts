// The app menu of the desktop UI: where its button is, its items and what they do
// (UI-9, BUILD-19).
import { describe, expect, it } from "vitest";

import { read } from "../../core/observable.ts";
import {
  appMenu,
  appMenuButton,
  appMenuItem,
  appMenuItems,
} from "../shared/testing/app-menu.ts";
import { panelElement } from "../shared/testing/locators.ts";
import { renderPlayer } from "./testing/render-desktop.ts";

describe("the app menu button", () => {
  it("is the last one of the control panel and opens the menu (UI-9)", async () => {
    await renderPlayer();
    const last = [...panelElement().querySelectorAll("button")].at(-1);
    expect(last).toBe(appMenuButton.element());
    await expect
      .element(appMenuButton)
      .toHaveAttribute("aria-haspopup", "menu");
    await expect
      .element(appMenuButton)
      .toHaveAttribute("aria-expanded", "false");

    await appMenuButton.click();

    await expect.element(appMenu).toBeVisible();
    await expect
      .element(appMenuButton)
      .toHaveAttribute("aria-expanded", "true");
    expect(appMenuItems()).toEqual([
      "Open file",
      "Dictionaries",
      "Settings",
      "About",
    ]);
  });
});

describe("an item of the app menu", () => {
  it.each([
    ["Dictionaries", "dictionaries"],
    ["Settings", "settings"],
    ["About", "about"],
  ])("opens %s in place of the menu (UI-9)", async (name, panel) => {
    const { app } = await renderPlayer();
    await appMenuButton.click();

    await appMenuItem(name).click();

    expect(read(app.openPanel)).toBe(panel);
    await expect.element(appMenu).not.toBeInTheDocument();
    await expect.element(appMenuButton).toHaveFocus();
  });

  it("Open file shows the file dialog during the click", async () => {
    const { fileAccess } = await renderPlayer();
    fileAccess.nextPick("cancelled");
    const { dialogsShown } = fileAccess;
    await appMenuButton.click();

    // Not of Playwright, which waits: this one returns once the click is over.
    (appMenuItem("Open file").element() as HTMLElement).click();

    expect(fileAccess.dialogsShown).toBe(dialogsShown + 1);
    await expect.element(appMenu).not.toBeInTheDocument();
    await expect.element(appMenuButton).toHaveFocus();
  });
});

describe("the Install item (BUILD-19)", () => {
  it("is there only while the browser offers to install, and asks during the click", async () => {
    const { appInstaller } = await renderPlayer();
    await appMenuButton.click();
    expect(appMenuItems()).not.toContain("Install");

    appInstaller.offer();
    await expect.element(appMenuItem("Install")).toBeVisible();
    expect(appMenuItems()).toEqual([
      "Open file",
      "Dictionaries",
      "Settings",
      "Install",
      "About",
    ]);
    (appMenuItem("Install").element() as HTMLElement).click();

    expect(appInstaller.prompts).toBe(1);
    await expect.element(appMenu).not.toBeInTheDocument();
    await appMenuButton.click();
    expect(appMenuItems()).not.toContain("Install");
  });
});
