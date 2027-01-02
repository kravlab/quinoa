// Settings and About of the desktop UI: panels over the video, one at a time with
// the dictionary settings (UI-3, UI-4, UI-9).
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { DECODER_SOURCE_FILES } from "../shared/settings/licence-files.ts";
import { appMenuButton, appMenuItem } from "../shared/testing/app-menu.ts";
import { settings as dictionarySettings } from "../shared/testing/dictionary-settings.ts";
import { panelElement } from "../shared/testing/locators.ts";
import { boxOf, textContrasts } from "../shared/testing/looks.ts";
import {
  aboutPanel,
  settingsPanel,
  uiChoiceButton,
  uiChoices,
} from "../shared/testing/settings.ts";
import {
  renderDesktop,
  renderPlayer,
  renderPlaying,
} from "./testing/render-desktop.ts";

/** Demands the 4.5 of level AA for every text in `element`. */
function expectReadable(element: Element, texts: string[]): void {
  const contrasts = textContrasts(element);
  expect(Object.keys(contrasts)).toEqual(texts);
  for (const [text, ratio] of Object.entries(contrasts)) {
    expect(ratio, text).toBeGreaterThanOrEqual(4.5);
  }
}

describe("the UI choice of Settings (UI-3)", () => {
  it("offers Auto, Desktop and Mobile, and marks the one that is chosen", async () => {
    const { app } = await renderDesktop();
    app.commands.run({ id: "app.open-settings" });
    await expect.element(settingsPanel).toBeVisible();
    expect(uiChoices()).toEqual({ Auto: true, Desktop: false, Mobile: false });

    await uiChoiceButton("Mobile").click();

    expect(read(app.uiChoice)).toBe("mobile");
    await expect
      .element(uiChoiceButton("Mobile"))
      .toHaveAttribute("aria-pressed", "true");
    expect(uiChoices()).toEqual({ Auto: false, Desktop: false, Mobile: true });
    // Nothing changes before the next start.
    await expect
      .element(page.getByRole("main"))
      .toHaveAttribute("data-ui", "desktop");
  });

  it("says that a choice applies at the next start", async () => {
    const { app } = await renderDesktop();

    app.commands.run({ id: "app.open-settings" });

    await expect
      .element(
        settingsPanel.getByText(
          "A new choice applies the next time Quinoa starts.",
          { exact: true },
        ),
      )
      .toBeVisible();
  });
});

describe("About (UI-4)", () => {
  it("shows the app and its build version, as text to copy", async () => {
    const { app } = await renderDesktop();

    app.commands.run({ id: "app.open-about" });

    const version = aboutPanel.getByText("Build version: 0123abc", {
      exact: true,
    });
    await expect.element(version).toBeVisible();
    await expect
      .element(aboutPanel.getByText("Quinoa", { exact: true }))
      .toBeVisible();
    getSelection()!.selectAllChildren(version.element());
    expect(getSelection()!.toString()).toBe("Build version: 0123abc");
  });

  it("breaks a long version instead of widening the panel", async () => {
    await page.viewport(320, 360);
    const { app } = await renderDesktop();
    app.commands.run({ id: "app.open-about" });
    await expect.element(aboutPanel).toBeVisible();
    const element = aboutPanel.element();
    const { width } = boxOf(element);
    const version = aboutPanel.getByText("Build version: 0123abc").element();
    const content = version.parentElement!;

    // As long as a whole commit hash with a suffix, in one word.
    version.textContent = `Build version: ${"0123456789".repeat(6)}`;

    expect(boxOf(element).width).toBe(width);
    expect(element.scrollWidth).toBe(element.clientWidth);
    expect(content.scrollWidth).toBe(content.clientWidth);
  });
});

describe.each([
  ["Settings", settingsPanel],
  ["About", aboutPanel],
])("the panel of %s (UI-9)", (name, panel) => {
  it("is over the video at its left edge, and the video plays on", async () => {
    await page.viewport(800, 450);
    const { app, engine } = await renderPlaying();
    const session = read(app.player.playbackSession);

    await appMenuButton.click();
    await appMenuItem(name).click();

    await expect.element(panel).toBeVisible();
    const { left, top, bottom, width } = boxOf(panel);
    expect([left, top]).toEqual([0, 0]);
    expect(bottom).toBeCloseTo(boxOf(panelElement()).top, 0);
    expect(width).toBeLessThan(400);
    expect(read(engine.playback).paused).toBe(false);
    expect(read(app.player.playbackSession)).toBe(session);
  });

  it("is closed by its close button and by Esc (PLAY-16)", async () => {
    await renderPlayer();
    await appMenuButton.click();
    await appMenuItem(name).click();

    await panel.getByRole("button", { name: "Close", exact: true }).click();
    await expect.element(panel).not.toBeInTheDocument();

    await appMenuButton.click();
    await appMenuItem(name).click();
    await expect.element(panel).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(panel).not.toBeInTheDocument();
  });

  it("goes when the dictionary settings open, and takes their place", async () => {
    await renderPlayer();
    await appMenuButton.click();
    await appMenuItem(name).click();
    await expect.element(panel).toBeVisible();

    await appMenuButton.click();
    await expect.element(panel).not.toBeInTheDocument();
    await appMenuItem("Dictionaries").click();
    await expect.element(dictionarySettings).toBeVisible();

    await appMenuButton.click();
    await appMenuItem(name).click();
    await expect.element(panel).toBeVisible();
    expect(dictionarySettings.elements()).toEqual([]);
  });
});

describe("the look of Settings and About (UI-11)", () => {
  it("can be read", async () => {
    const { app } = await renderDesktop();

    app.commands.run({ id: "app.open-settings" });
    await expect.element(settingsPanel).toBeVisible();
    expectReadable(settingsPanel.element(), [
      "Settings",
      "Interface",
      "Auto",
      "Desktop",
      "Mobile",
      "A new choice applies the next time Quinoa starts.",
      "Old video formats",
      "The decoder plays videos in old formats such as AVI, MPG and WMV, and sound such as AC-3.",
      "Downloaded (about 2\u00a0MB)",
      "Remove",
    ]);

    app.commands.run({ id: "app.open-about" });
    await expect.element(aboutPanel).toBeVisible();
    expectReadable(aboutPanel.element(), [
      "About",
      "Quinoa",
      "Build version: 0123abc",
      "Open-source licences",
      "This software uses libraries from the FFmpeg project under the LGPLv2.1",
      "The sound and picture of old video formats are decoded by FFmpeg.",
      "Third-party software",
      "LGPL 2.1 licence text",
      "Source code of the decoder",
      ...DECODER_SOURCE_FILES,
    ]);
  });
});
