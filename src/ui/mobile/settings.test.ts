// Settings and About of the mobile UI, each a full-screen view: what opens and
// closes them, and what stays of the player behind them (UI-3, UI-4, UI-9). What is
// in them is tested with the desktop UI, which shares it.
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { read } from "../../core/observable.ts";
import {
  appMenu,
  appMenuButton,
  appMenuItem,
} from "../shared/testing/app-menu.ts";
import { settings as dictionarySettings } from "../shared/testing/dictionary-settings.ts";
import { panelElement } from "../shared/testing/locators.ts";
import { textContrasts } from "../shared/testing/looks.ts";
import { aboutPanel, settingsPanel } from "../shared/testing/settings.ts";
import { backButtonOf, hitAcrossScreen } from "./testing/full-screen-view.ts";
import { renderPlayer, renderPlaying } from "./testing/render-mobile.ts";

describe.each([
  ["Settings", settingsPanel],
  ["About", aboutPanel],
])("the view of %s (UI-9)", (name, view) => {
  /** The Back button of the view. */
  const backButton = backButtonOf(view);

  it("opens from the app menu with the focus on its title, and closes with Back, while the video plays on", async () => {
    const { app, engine } = await renderPlaying();
    const session = read(app.player.playbackSession);
    await appMenuButton.click();

    await appMenuItem(name).click();

    await expect.element(view).toBeVisible();
    expect(appMenu.elements()).toEqual([]);
    await expect
      .element(view.getByRole("heading", { name, exact: true }))
      .toHaveFocus();
    await backButton.click();
    await expect.element(view).not.toBeInTheDocument();
    expect(read(engine.playback).paused).toBe(false);
    expect(read(app.player.playbackSession)).toBe(session);
  });

  it("hides the player from fingers and from the focus, and its failure too", async () => {
    const { app, engine } = await renderPlayer();
    engine.fail(new Error("decode"));
    const failure = page.getByRole("alert");
    await expect.element(failure).toBeVisible();

    await appMenuButton.click();
    await appMenuItem(name).click();
    await expect.element(view).toBeVisible();

    expect(failure.elements()).toEqual([]);
    for (const part of [
      page.getByTestId("video-area").element(),
      panelElement(),
    ])
      expect(part.closest("[inert]")).not.toBeNull();
    expect(hitAcrossScreen(view.element())).not.toContain(false);
    app.commands.run({ id: "app.close-panel" });
    await expect.element(failure).toBeVisible();
    expect(document.querySelectorAll("[inert]")).toHaveLength(0);
  });

  it("can be read, and so can the menu (UI-11)", async () => {
    await renderPlayer();
    await appMenuButton.click();
    const ofMenu = Object.values(textContrasts(appMenu.element()));
    await appMenuItem(name).click();
    await expect.element(view).toBeVisible();

    const contrasts = textContrasts(view.element());
    expect(Object.keys(contrasts)).toContain(name);
    for (const ratio of [...ofMenu, ...Object.values(contrasts)]) {
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("a view that opens over another (UI-9)", () => {
  it("takes its place, with the focus on its own title", async () => {
    const { app } = await renderPlayer();
    app.commands.run({ id: "app.open-settings" });
    await expect.element(settingsPanel).toBeVisible();

    app.commands.run({ id: "app.open-about" });

    await expect
      .element(aboutPanel.getByRole("heading", { name: "About" }))
      .toHaveFocus();
    expect(settingsPanel.elements()).toEqual([]);
  });

  it("takes the focus to its own title from a control of the view before it", async () => {
    const { app } = await renderPlayer();
    app.commands.run({ id: "app.open-settings" });
    await expect.element(settingsPanel).toBeVisible();
    // A control that both views have, which would keep the focus in a reused view.
    backButtonOf(settingsPanel).element().focus();

    app.commands.run({ id: "dict.open-settings" });

    await expect
      .element(
        dictionarySettings.getByRole("heading", { name: "Dictionaries" }),
      )
      .toHaveFocus();
  });
});
