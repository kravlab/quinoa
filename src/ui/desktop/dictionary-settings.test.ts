// The dictionary settings panel of the desktop UI: what opens and closes it, and
// where it lies (UI-9, POP-24, PLAY-16).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import type { AppHarness } from "../../core/testing/app-harness.ts";
import { at } from "../shared/testing/words.ts";
import {
  panelShown,
  pass,
  renderPlaying,
  useFakeTime,
} from "./testing/hiding-panel.ts";
import { panelElement } from "./testing/locators.ts";
import { reachable, textContrasts } from "./testing/looks.ts";
import { renderDesktop, renderPlayer } from "./testing/render-desktop.ts";
import {
  clickText,
  popUp,
  popUpButton,
  renderWithCues,
} from "./testing/translation-pop-up.ts";

/** The open dictionary settings. */
const settings = page.getByRole("region", { name: "Dictionaries" });

/** Where the open dictionary settings are in the window. */
const settingsBox = () => settings.element().getBoundingClientRect();

/** The close button of the dictionary settings. */
const closeButton = settings.getByRole("button", {
  name: "Close",
  exact: true,
});

/** Opens the dictionary settings, as the app menu of a later ticket will. */
async function openSettings({ app }: AppHarness): Promise<void> {
  app.commands.run({ id: "dict.open-settings" });
  await expect.element(settings).toBeVisible();
}

describe("the dictionary settings", () => {
  it("open from the pop-up, which goes, and the video stays paused", async () => {
    const { engine } = await renderWithCues();
    await engine.play();
    await clickText("panic");

    await popUpButton("Connect a dictionary").click();

    await expect.element(settings).toBeVisible();
    await expect.element(popUp).not.toBeInTheDocument();
    expect(read(engine.playback).paused).toBe(true);
  });

  it("are closed by their close button", async () => {
    const harness = await renderPlayer();
    await openSettings(harness);

    await closeButton.click();

    await expect.element(settings).not.toBeInTheDocument();
  });

  it("are shown also with no video open, over the empty area", async () => {
    const harness = await renderDesktop();

    await openSettings(harness);
    await closeButton.click();

    await expect.element(settings).not.toBeInTheDocument();
  });

  it("are closed by Esc also with no video open (PLAY-16)", async () => {
    const harness = await renderDesktop();
    await openSettings(harness);

    await userEvent.keyboard("{Escape}");

    await expect.element(settings).not.toBeInTheDocument();
  });

  it.each([
    { key: "{Escape}", open: false, when: "Esc with no panel open" },
    { key: "[Space]", open: true, when: "another key beside an open panel" },
  ])(
    "leave the browser its key with no video open: $when",
    async ({ key, open }) => {
      const harness = await renderDesktop();
      if (open) await openSettings(harness);
      const prevented: boolean[] = [];
      // Added after the UI's own listener of the window, so it runs after it.
      window.addEventListener(
        "keydown",
        (event) => prevented.push(event.defaultPrevented),
        { once: true },
      );

      await userEvent.keyboard(key);

      expect(prevented).toEqual([false]);
    },
  );
});

describe("the place of the dictionary settings (UI-9)", () => {
  it("is over the video at its left edge, down to the control panel", async () => {
    await page.viewport(800, 450);
    const harness = await renderPlayer();

    await openSettings(harness);

    const { left, top, bottom, width } = settingsBox();
    expect([left, top]).toEqual([0, 0]);
    expect(bottom).toBeCloseTo(panelElement().getBoundingClientRect().top, 0);
    // Most of the video stays in sight.
    expect(width).toBeGreaterThan(240);
    expect(width).toBeLessThan(400);
    const hit = document.elementFromPoint(width / 2, bottom / 2);
    expect(settings.element().contains(hit)).toBe(true);
  });

  it("is under a Notice, which stays in reach", async () => {
    await page.viewport(420, 450);
    const harness = await renderPlayer();
    await openSettings(harness);

    harness.app.reportUnexpectedError(new Error("bug"));

    const notice = page.getByRole("alert");
    await expect.element(notice).toBeVisible();
    const { left } = notice.element().getBoundingClientRect();
    expect(settingsBox().right).toBeGreaterThan(left + 100);
    expect(reachable(notice.getByText("Something went wrong.").element())).toBe(
      true,
    );
  });

  it("is under the Translation pop-up", async () => {
    const harness = await renderWithCues();
    await openSettings(harness);

    await clickText("panic");

    await expect.element(popUp).toBeVisible();
    const { left, top } = popUp.element().getBoundingClientRect();
    expect(settingsBox().right).toBeGreaterThan(left + 20);
    const hit = document.elementFromPoint(left + 10, top + 10);
    expect(popUp.element().contains(hit)).toBe(true);
  });
});

describe("the player beside the dictionary settings", () => {
  useFakeTime();

  it("plays on, and they stay as the control panel goes", async () => {
    await page.viewport(800, 450);
    const { app, engine } = await renderPlaying();

    app.commands.run({ id: "dict.open-settings" });
    await tick();
    await pass(3_000);

    expect(read(engine.playback).paused).toBe(false);
    expect(panelShown()).toBe(false);
    expect(settings.elements()).toHaveLength(1);
    expect(settingsBox().bottom).toBe(450);
  });
});

describe("what closes the dictionary settings", () => {
  it("is Esc, after the pop-up and before fullscreen (PLAY-16)", async () => {
    const harness = await renderWithCues();
    const { fullscreen } = harness;
    await fullscreen.enter();
    await openSettings(harness);
    await clickText("panic");
    await expect.element(popUp).toBeVisible();

    await userEvent.keyboard("{Escape}");
    await expect.element(popUp).not.toBeInTheDocument();
    expect(settings.elements()).toHaveLength(1);

    await userEvent.keyboard("{Escape}");
    await expect.element(settings).not.toBeInTheDocument();
    expect(read(fullscreen.active)).toBe(true);

    await userEvent.keyboard("{Escape}");
    expect(read(fullscreen.active)).toBe(false);
  });

  it("is no click outside them", async () => {
    await page.viewport(800, 450);
    const harness = await renderPlayer();
    await openSettings(harness);

    await userEvent.click(
      page.getByTestId("video-area"),
      at({ x: 700, y: 100 }),
    );

    await tick();
    expect(settings.elements()).toHaveLength(1);
  });
});

describe("the keyboard", () => {
  it("is not taken by the dictionary settings, and works after them", async () => {
    const harness = await renderPlayer();
    await openSettings(harness);
    expect(settings.element().contains(document.activeElement)).toBe(false);

    await closeButton.click();
    await expect.element(settings).not.toBeInTheDocument();
    await userEvent.keyboard("[Space]");

    expect(read(harness.engine.playback).paused).toBe(false);
  });
});

describe("the look of the dictionary settings", () => {
  it("has a title that can be read (UI-11)", async () => {
    const harness = await renderPlayer();

    await openSettings(harness);

    const contrasts = textContrasts(settings.element());
    expect(Object.keys(contrasts)).toEqual(["Dictionaries"]);
    expect(contrasts["Dictionaries"]).toBeGreaterThanOrEqual(4.5);
  });
});
