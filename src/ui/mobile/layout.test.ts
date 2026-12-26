// How the mobile UI shares the screen, upright and on its side: the panel and its
// menus (UI-11, PLAY-10).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { button, panelElement } from "../shared/testing/locators.ts";
import { encodingButton, encodingItem } from "../shared/testing/encoding.ts";
import { reachable } from "../shared/testing/looks.ts";
import {
  subtitlesButton,
  subtitlesMenu,
} from "../shared/testing/subtitles-menu.ts";
import {
  renderPlayer,
  renderPlayerWithTracks,
} from "./testing/render-mobile.ts";
import {
  beyondTheSides,
  controls,
  onScreen,
  SCREENS,
} from "./testing/targets.ts";

/** Where an element is in the window. */
const boxOf = (element: Element) => element.getBoundingClientRect();

/** How many rows the buttons of the panel take. */
const buttonRows = () =>
  new Set(
    [...panelElement().querySelectorAll("button")].map(
      (each) => boxOf(each).top,
    ),
  ).size;

describe.each(SCREENS)("a screen of %i by %i px", (width, height) => {
  it("holds the whole panel, with the slider in a row of its own", async () => {
    await page.viewport(width, height);
    await renderPlayer(36_000_000);
    await expect.element(button("Open")).toBeVisible();
    const slider = boxOf(page.getByRole("slider").element());

    expect(beyondTheSides()).toEqual([]);
    expect(controls().filter((each) => !reachable(each))).toEqual([]);
    expect(document.documentElement.scrollWidth).toBe(width);
    expect(slider.width).toBeGreaterThan(width / 2);
    for (const each of panelElement().querySelectorAll("button")) {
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
});
