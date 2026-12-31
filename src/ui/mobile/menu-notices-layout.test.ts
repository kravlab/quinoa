// The room the open menus of the panel leave to the stack of Notices on a phone
// (ERR-8, PLAY-27).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import type { AppHarness } from "../../core/testing/app-harness.ts";
import { appMenu, appMenuButton } from "../shared/testing/app-menu.ts";
import {
  audioButton,
  audioMenu,
  audioRows,
  FOUR_AUDIO_TRACKS,
} from "../shared/testing/audio-menu.ts";
import { button } from "../shared/testing/locators.ts";
import { reachable } from "../shared/testing/looks.ts";
import {
  subtitlesButton,
  subtitlesMenu,
} from "../shared/testing/subtitles-menu.ts";
import { loadBroken } from "../shared/testing/track-marks.ts";
import {
  renderPlayer,
  renderPlayerWithAudio,
} from "./testing/render-mobile.ts";
import { controls } from "./testing/targets.ts";

/** Shows an error Notice with two actions, which stays until closed. */
async function showError(harness: AppHarness): Promise<Element> {
  await loadBroken(harness, 1, "sub.unparsable");
  const alert = page.getByRole("alert");
  await expect.element(alert).toBeVisible();
  return alert.element();
}

/** The buttons in `element` that a finger cannot get to. */
const covered = (element: Element) =>
  controls(element).filter((each) => !reachable(each));

describe.each([
  [360, 740],
  [844, 390],
])("on a screen of %i by %i px", (width, height) => {
  it("the open Subtitles menu stays below a Notice", async () => {
    await page.viewport(width, height);
    const harness = await renderPlayer();
    await subtitlesButton.click();
    await expect.element(subtitlesMenu).toBeVisible();

    const notice = await showError(harness);

    const { bottom } = notice.getBoundingClientRect();
    await expect
      .poll(() => subtitlesMenu.element().getBoundingClientRect().top)
      .toBeGreaterThanOrEqual(bottom);
    expect(covered(notice)).toEqual([]);
  });

  it("the open app menu stays below a Notice, with every item in reach", async () => {
    await page.viewport(width, height);
    const harness = await renderPlayer();
    await appMenuButton.click();
    await expect.element(appMenu).toBeVisible();

    const notice = await showError(harness);

    const { bottom } = notice.getBoundingClientRect();
    await expect
      .poll(() => appMenu.element().getBoundingClientRect().top)
      .toBeGreaterThanOrEqual(bottom);
    expect(covered(notice)).toEqual([]);
    expect(controls(appMenu.element())).toHaveLength(4);
    expect(covered(appMenu.element())).toEqual([]);
  });

  it("the open Speed menu stays below a Notice, with every speed in reach", async () => {
    await page.viewport(width, height);
    const harness = await renderPlayer();
    await button("Speed: 1×").click();
    const menu = page.getByRole("menu");
    await expect.element(menu).toBeVisible();

    const notice = await showError(harness);

    const { bottom } = notice.getBoundingClientRect();
    await expect
      .poll(() => menu.element().getBoundingClientRect().top)
      .toBeGreaterThanOrEqual(bottom);
    expect(covered(notice)).toEqual([]);
    expect(controls(menu.element())).toHaveLength(7);
    expect(covered(menu.element())).toEqual([]);
  });

  it("the open Audio menu stays below a Notice, with every row in reach", async () => {
    await page.viewport(width, height);
    const harness = await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);
    await audioButton.click();
    await expect.element(audioMenu).toBeVisible();

    const notice = await showError(harness);

    const { bottom } = notice.getBoundingClientRect();
    await expect
      .poll(() => audioMenu.element().getBoundingClientRect().top)
      .toBeGreaterThanOrEqual(bottom);
    expect(covered(notice)).toEqual([]);
    expect(audioRows.elements()).toHaveLength(4);
    expect(covered(audioMenu.element())).toEqual([]);
  });
});
