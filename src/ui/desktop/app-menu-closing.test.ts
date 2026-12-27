// What closes the app menu of the desktop UI and what does not, and that it goes
// with the control panel for good (UI-9).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import {
  appMenu,
  appMenuButton,
  appMenuItem,
} from "../shared/testing/app-menu.ts";
import {
  panelShown,
  pass,
  pointer,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import { renderPlayer, renderPlaying } from "./testing/render-desktop.ts";

/** Clicks the picture beside a panel at its left edge, away from every control. */
async function clickVideo(): Promise<void> {
  await page.viewport(800, 450);
  await page.getByTestId("video-area").click({ position: { x: 700, y: 100 } });
}

describe("the app menu closes", () => {
  it("on a click outside of it", async () => {
    const { app } = await renderPlayer();
    await appMenuButton.click();
    await expect.element(appMenu).toBeVisible();

    await clickVideo();

    await expect.element(appMenu).not.toBeInTheDocument();
    expect(read(app.openPanel)).toBeNull();
  });

  it("when the focus moves on to another control", async () => {
    await renderPlayer();
    await appMenuButton.click();
    await expect.element(appMenuItem("Open file")).toHaveFocus();

    // Back past the button of the menu.
    await userEvent.keyboard("{Shift>}{Tab}{Tab}{/Shift}");

    await expect.element(appMenu).not.toBeInTheDocument();
  });

  it("on a click on its button, and stays closed", async () => {
    const { app } = await renderPlayer();
    await appMenuButton.click();
    await expect.element(appMenu).toBeVisible();

    await appMenuButton.click();

    await expect.element(appMenu).not.toBeInTheDocument();
    await expect.element(appMenuButton).toHaveFocus();
    expect(read(app.openPanel)).toBeNull();
  });
});

describe("the app menu stays open", () => {
  // As when a dialog of the browser opens: the element is told that it lost the
  // focus, and stays the active one.
  it("when only the window loses the focus", async () => {
    await renderPlayer();
    await appMenuButton.click();
    await expect.element(appMenuItem("Open file")).toHaveFocus();

    appMenuItem("Open file")
      .element()
      .dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    await tick();

    expect(appMenu.elements()).toHaveLength(1);
  });
});

describe("a panel that the app menu has opened", () => {
  it("stays when the focus leaves the button of the menu", async () => {
    const { app } = await renderPlayer();
    await appMenuButton.click();
    await appMenuItem("Settings").click();
    await expect.element(appMenuButton).toHaveFocus();

    await clickVideo();

    await expect.element(appMenuButton).not.toHaveFocus();
    expect(read(app.openPanel)).toBe("settings");
  });
});

describe("the control panel that goes", () => {
  useFakeTime();

  it("takes the open menu with it for good (UI-9)", async () => {
    const { app } = await renderPlaying();
    // Without a pointer, which would be input.
    app.commands.run({ id: "app.open-menu" });
    await tick();
    expect(appMenu.elements()).toHaveLength(1);

    await pass(3_000);
    expect(panelShown()).toBe(false);
    expect(read(app.openPanel)).toBeNull();
    await pointer("pointermove", { x: 100 });

    expect(panelShown()).toBe(true);
    expect(appMenu.elements()).toHaveLength(0);
  });

  it("leaves the panel over the video that the menu has opened", async () => {
    const { app } = await renderPlaying();
    app.commands.run({ id: "app.open-about" });
    await tick();

    await pass(3_000);

    expect(panelShown()).toBe(false);
    expect(read(app.openPanel)).toBe("about");
  });
});
