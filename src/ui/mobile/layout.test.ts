// How the mobile UI shares the screen, upright and on its side: the panel and its
// menus (UI-11, PLAY-10).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { audioTrack } from "../../core/testing/audio-tracks.ts";
import {
  appMenu,
  appMenuButton,
  appMenuItem,
} from "../shared/testing/app-menu.ts";
import {
  audioButton,
  audioMenu,
  audioRows,
  FOUR_AUDIO_TRACKS,
} from "../shared/testing/audio-menu.ts";
import { button, panelElement } from "../shared/testing/locators.ts";
import { encodingButton, encodingItem } from "../shared/testing/encoding.ts";
import { boxOf, reachable } from "../shared/testing/looks.ts";
import {
  rowButton,
  subtitlesButton,
  subtitlesMenu,
  valueButton,
  valueField,
} from "../shared/testing/subtitles-menu.ts";
import {
  renderMobile,
  renderPlayer,
  renderPlayerWithAudio,
  renderPlayerWithTracks,
} from "./testing/render-mobile.ts";
import {
  beyondTheSides,
  controls,
  onScreen,
  SCREENS,
} from "./testing/targets.ts";

/** The buttons of the panel without that of the app menu, beside the slider. */
const lowerButtons = () =>
  [...panelElement().querySelectorAll("button")].filter(
    (each) => each !== appMenuButton.element(),
  );

/** How many rows the buttons below the slider take. */
const buttonRows = () =>
  new Set(lowerButtons().map((each) => boxOf(each).top)).size;

describe.each(SCREENS)("a screen of %i by %i px", (width, height) => {
  it("holds the whole panel, with the slider above all buttons but the app menu's", async () => {
    await page.viewport(width, height);
    await renderPlayer(36_000_000);
    await expect.element(button("Open")).toBeVisible();
    const slider = boxOf(page.getByRole("slider").element());

    expect(beyondTheSides()).toEqual([]);
    expect(controls().filter((each) => !reachable(each))).toEqual([]);
    expect(document.documentElement.scrollWidth).toBe(width);
    // Long enough to drag along, beside the times and the app menu button.
    expect(slider.width).toBeGreaterThan(width * 0.4);
    for (const each of lowerButtons()) {
      expect(boxOf(each).top).toBeGreaterThanOrEqual(slider.bottom);
    }
  });

  it("has all seven speeds within reach, above the panel", async () => {
    await page.viewport(width, height);
    await renderPlayer();
    await button("Speed: 1×").click();
    const menu = page.getByRole("menu").element();
    const items = page.getByRole("menuitemradio").elements();

    expect(onScreen(menu)).toBe(true);
    expect(boxOf(menu).bottom).toBeLessThanOrEqual(boxOf(panelElement()).top);
    expect(items).toHaveLength(7);
    expect(items.filter((item) => !reachable(item))).toEqual([]);
  });

  it("has every Audio track within reach, above the panel, also with long names", async () => {
    await page.viewport(width, height);
    await renderPlayerWithAudio(
      Array.from({ length: 8 }, (_, index) =>
        audioTrack(index + 1, { name: "a".repeat(100) }),
      ),
    );
    await audioButton.click();
    const menu = audioMenu.element();

    expect(onScreen(menu)).toBe(true);
    expect(boxOf(menu).bottom).toBeLessThanOrEqual(boxOf(panelElement()).top);
    expect(menu.scrollWidth).toBe(menu.clientWidth);
    const rows = audioRows.elements();
    expect(rows).toHaveLength(8);
    expect(rows.filter((row) => !reachable(row))).toEqual([]);
  });

  it("has the Speed and the Audio menu above their own buttons, or at the edge", async () => {
    await page.viewport(width, height);
    await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);

    for (const opener of [button("Speed: 1×"), audioButton]) {
      await opener.click();
      const menu = boxOf(page.getByRole("menu"));
      const { left, right } = boxOf(opener);

      const shift = Math.abs((menu.left + menu.right - left - right) / 2);
      const atTheEdge = menu.left < 8.5 || menu.right > width - 8.5;
      expect(shift < 1 || atTheEdge).toBe(true);
    }
  });

  it.each([
    ["the panel", renderPlayer],
    ["the empty video area", renderMobile],
  ])(
    "has every item of the app menu of %s within reach, above its button (UI-9)",
    async (_place, renderUi) => {
      await page.viewport(width, height);
      const { appInstaller } = await renderUi();
      appInstaller.offer();
      await appMenuButton.click();
      await expect.element(appMenuItem("Install")).toBeVisible();
      const menu = appMenu.element();

      expect(onScreen(menu)).toBe(true);
      expect(boxOf(menu).bottom).toBeLessThanOrEqual(boxOf(appMenuButton).top);
      expect(controls(menu)).toHaveLength(5);
      expect(controls(menu).filter((each) => !reachable(each))).toEqual([]);
    },
  );

  it("has every item of the Subtitles menu within reach", async () => {
    await page.viewport(width, height);
    await renderPlayerWithTracks();
    await subtitlesButton.click();
    await encodingButton(2).click();
    await expect.element(encodingItem(2, "KOI8-R")).toBeVisible();
    const menu = subtitlesMenu.element();

    expect(onScreen(menu)).toBe(true);
    expect(boxOf(menu).bottom).toBeLessThanOrEqual(boxOf(panelElement()).top);
    expect(menu.scrollWidth).toBe(menu.clientWidth);
    expect(controls(menu).filter((each) => !reachable(each))).toEqual([]);
  });

  it("has the open field of an offset with its buttons within reach", async () => {
    await page.viewport(width, height);
    await renderPlayerWithTracks();
    await subtitlesButton.click();
    await valueButton(1, "Subtitle offset").click();
    const field = valueField(1, "Subtitle offset");
    await expect.element(field).toBeVisible();
    const menu = subtitlesMenu.element();

    expect(beyondTheSides()).toEqual([]);
    expect(menu.scrollWidth).toBe(menu.clientWidth);
    expect(controls(menu).filter((each) => !reachable(each))).toEqual([]);
    // Room for a few digits also where the row is narrowest.
    expect(boxOf(field).width).toBeGreaterThanOrEqual(48);
    // In one row: the buttons, the field and its unit.
    const row = [
      "Decrease subtitle offset",
      "Change sign",
      "Insert colon",
      "Increase subtitle offset",
    ].map((name) => boxOf(rowButton(1, name)));
    expect(new Set(row.map(({ top }) => top)).size).toBe(1);
    expect(row.map(({ left }) => left)).toEqual(
      row.map(({ left }) => left).toSorted((one, other) => one - other),
    );
  });
});

describe("the buttons of the panel", () => {
  it.each([
    [320, 568, 3],
    [360, 740, 2],
    [412, 915, 2],
    [740, 360, 1],
    [844, 390, 1],
  ])("on %i by %i px take %i rows", async (width, height, rows) => {
    await page.viewport(width, height);
    await renderPlayer();
    await expect.element(button("Open")).toBeVisible();

    expect(buttonRows()).toBe(rows);
  });

  // One row more on some screens: no control gets smaller than a finger needs.
  it.each([
    [320, 568, 4],
    [360, 740, 3],
    [412, 915, 2],
    [740, 360, 2],
    [844, 390, 1],
  ])(
    "on %i by %i px take %i rows with the Audio button",
    async (width, height, rows) => {
      await page.viewport(width, height);
      await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);
      await expect.element(audioButton).toBeVisible();

      expect(buttonRows()).toBe(rows);
      expect(beyondTheSides()).toEqual([]);
    },
  );
});
