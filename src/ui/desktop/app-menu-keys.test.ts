// The keys and the focus of the app menu of the desktop UI (PLAY-16, UI-9), which
// has those of the other menus (PLAY-25).
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import {
  appMenu,
  appMenuButton,
  appMenuItem,
} from "../shared/testing/app-menu.ts";
import { clickText, popUp } from "../shared/testing/translation-pop-up.ts";
import { renderPlayer } from "./testing/render-desktop.ts";
import { renderWithCues } from "./testing/render-pop-up.ts";

describe("an offer to install that ends while its item has the focus", () => {
  it("leaves the menu open with the focus on the next item (BUILD-19)", async () => {
    const { appInstaller } = await renderPlayer();
    appInstaller.offer();
    await appMenuButton.click();
    await userEvent.keyboard("[ArrowDown>3/]");
    await expect.element(appMenuItem("Install")).toHaveFocus();

    // As when the user installs the app with the browser and not with the menu.
    appInstaller.install();

    await expect.element(appMenuItem("Install")).not.toBeInTheDocument();
    await expect.element(appMenuItem("About")).toHaveFocus();
    await userEvent.keyboard("[ArrowUp]");
    await expect.element(appMenuItem("Settings")).toHaveFocus();
  });
});

describe("the keys of the open app menu", () => {
  it("move between its items with Up and Down, not the volume", async () => {
    const { engine } = await renderPlayer();
    engine.setVolume(0.5);
    await appMenuButton.click();
    await expect.element(appMenu).toBeVisible();
    await expect.element(appMenuItem("Open file")).toHaveFocus();

    await userEvent.keyboard("[ArrowDown][ArrowDown]");
    await expect.element(appMenuItem("Settings")).toHaveFocus();
    await userEvent.keyboard("[ArrowUp]");
    await expect.element(appMenuItem("Dictionaries")).toHaveFocus();

    // No wrapping around at the ends, as in the other menus.
    await userEvent.keyboard("[ArrowUp][ArrowUp]");
    await expect.element(appMenuItem("Open file")).toHaveFocus();
    await userEvent.keyboard("[ArrowDown>6/]");
    await expect.element(appMenuItem("About")).toHaveFocus();
    expect(engine.volume).toBe(0.5);
  });

  it("choose the item with the focus with Enter", async () => {
    const { app } = await renderPlayer();
    await appMenuButton.click();

    await userEvent.keyboard("[ArrowDown][Enter]");

    expect(read(app.openPanel)).toBe("dictionaries");
    await expect.element(appMenuButton).toHaveFocus();
  });

  it("close only the menu with Esc: fullscreen stays (PLAY-16)", async () => {
    const { fullscreen } = await renderPlayer();
    await userEvent.keyboard("[KeyF]");
    await appMenuButton.click();

    await userEvent.keyboard("[Escape]");

    await expect.element(appMenu).not.toBeInTheDocument();
    await expect.element(appMenuButton).toHaveFocus();
    expect(read(fullscreen.active)).toBe(true);

    await userEvent.keyboard("[Escape]");
    expect(read(fullscreen.active)).toBe(false);
  });

  it("close the Translation pop-up before the menu with Esc (PLAY-16)", async () => {
    const harness = await renderWithCues();
    await clickText("panic");
    await expect.element(popUp).toBeVisible();
    harness.app.commands.run({ id: "app.open-menu" });
    await expect.element(appMenuItem("Open file")).toHaveFocus();

    await userEvent.keyboard("[Escape]");
    await expect.element(popUp).not.toBeInTheDocument();
    await expect.element(appMenu).toBeVisible();

    await userEvent.keyboard("[Escape]");
    await expect.element(appMenu).not.toBeInTheDocument();
  });

  it("play and pause with Space, and choose nothing", async () => {
    const { app, engine } = await renderPlayer();
    await appMenuButton.click();
    await userEvent.keyboard("[ArrowDown]");

    await userEvent.keyboard("[Space]");
    expect(read(engine.playback).paused).toBe(false);
    await userEvent.keyboard("[Space]");
    expect(read(engine.playback).paused).toBe(true);

    expect(read(app.openPanel)).toBe("menu");
    await expect.element(appMenuItem("Dictionaries")).toHaveFocus();
  });
});
