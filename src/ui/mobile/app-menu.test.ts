// The app menu of the mobile UI: where its button is, its items and what they do
// (UI-9, BUILD-19). What the keys do in it is tested with the desktop UI, which
// shares it.
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { read } from "../../core/observable.ts";
import {
  appMenu,
  appMenuButton,
  appMenuItem,
  appMenuItems,
} from "../shared/testing/app-menu.ts";
import { panelElement } from "../shared/testing/locators.ts";
import { boxOf } from "../shared/testing/looks.ts";
import { renderMobile, renderPlayer } from "./testing/render-mobile.ts";
import { tap } from "./testing/touch.ts";

describe("the app menu button", () => {
  it("is at the right end of the row of the time slider and opens the menu (UI-9)", async () => {
    await page.viewport(360, 740);
    await renderPlayer();
    const slider = boxOf(page.getByRole("slider"));
    const button = boxOf(appMenuButton);
    expect(panelElement().contains(appMenuButton.element())).toBe(true);
    expect(button.top).toBeLessThan(slider.bottom);
    expect(button.bottom).toBeGreaterThan(slider.top);
    expect(button.left).toBeGreaterThan(slider.right);
    expect(360 - button.right).toBeLessThanOrEqual(8);

    await appMenuButton.click();

    await expect.element(appMenu).toBeVisible();
    expect(appMenuItems()).toEqual([
      "Open file",
      "Dictionaries",
      "Settings",
      "About",
    ]);
  });

  it("is in the bottom right corner of the empty video area too (UI-9)", async () => {
    await page.viewport(360, 740);
    const { app } = await renderMobile();
    const button = boxOf(appMenuButton);
    expect(360 - button.right).toBeLessThanOrEqual(16);
    expect(740 - button.bottom).toBeLessThanOrEqual(16);

    await appMenuButton.click();
    await appMenuItem("Dictionaries").click();

    expect(read(app.openPanel)).toBe("dictionaries");
    await expect.element(appMenu).not.toBeInTheDocument();
  });
});

describe("an item of the app menu under a finger", () => {
  it("Install is there only while the browser offers it, and asks once (BUILD-19)", async () => {
    const { app, appInstaller } = await renderPlayer();
    await tap(appMenuButton.element());
    expect(appMenuItems()).not.toContain("Install");
    appInstaller.offer();
    await expect.element(appMenuItem("Install")).toBeVisible();

    await tap(appMenuItem("Install").element());

    expect(appInstaller.prompts).toBe(1);
    expect(read(app.openPanel)).toBeNull();
    await tap(appMenuButton.element());
    expect(appMenuItems()).toEqual([
      "Open file",
      "Dictionaries",
      "Settings",
      "About",
    ]);
  });
});
