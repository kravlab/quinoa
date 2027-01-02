// The size of everything a finger presses in the mobile UI (UI-11).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { settled } from "../../core/testing/app-harness.ts";
import { appMenu, appMenuButton } from "../shared/testing/app-menu.ts";
import {
  audioButton,
  audioRows,
  FOUR_AUDIO_TRACKS,
} from "../shared/testing/audio-menu.ts";
import { encodingList, openList } from "../shared/testing/encoding.ts";
import {
  frameRateButton,
  frameRateList,
  SIDES,
} from "../shared/testing/frame-rate.ts";
import { button } from "../shared/testing/locators.ts";
import { settingsPanel } from "../shared/testing/settings.ts";
import {
  subtitlesButton,
  subtitlesMenu,
  valueButton,
  valueField,
} from "../shared/testing/subtitles-menu.ts";
import { loadBroken, marks } from "../shared/testing/track-marks.ts";
import {
  renderMobile,
  renderPlayer,
  renderPlayerWithAudio,
  renderPlayerWithTracks,
} from "./testing/render-mobile.ts";
import { beyondTheSides, controls, tooSmall } from "./testing/targets.ts";

describe("every control is at least 48 by 48 px", () => {
  it("in the empty video area", async () => {
    await renderMobile();
    await expect.element(button("Open file")).toBeVisible();

    expect(tooSmall()).toEqual([]);
  });

  it("in the control panel", async () => {
    await page.viewport(360, 740);
    await renderPlayer();
    await expect.element(button("Open")).toBeVisible();

    expect(controls()).toHaveLength(14);
    expect(tooSmall()).toEqual([]);
  });

  it("in the Speed menu", async () => {
    await page.viewport(360, 740);
    await renderPlayer();
    await button("Speed: 1×").click();
    await expect.element(page.getByRole("menu")).toBeVisible();

    expect(page.getByRole("menuitemradio").elements()).toHaveLength(7);
    expect(tooSmall()).toEqual([]);
  });

  it("in the Audio menu, with its button", async () => {
    await page.viewport(360, 740);
    await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);
    await audioButton.click();
    await expect.element(audioRows.nth(3)).toBeVisible();

    expect(tooSmall()).toEqual([]);
  });

  it("in the app menu", async () => {
    await page.viewport(360, 740);
    const { appInstaller } = await renderPlayer();
    appInstaller.offer();
    await appMenuButton.click();

    expect(controls(appMenu.element())).toHaveLength(5);
    expect(tooSmall()).toEqual([]);
  });

  it("in Settings", async () => {
    await page.viewport(320, 568);
    const { app } = await renderMobile();
    app.commands.run({ id: "app.open-settings" });
    await expect.element(settingsPanel).toBeVisible();

    // Back, the three choices and the button of the decoder.
    expect(controls(settingsPanel.element())).toHaveLength(5);
    expect(tooSmall()).toEqual([]);
    expect(beyondTheSides()).toEqual([]);
  });

  it("in the Subtitles menu with its Encoding list", async () => {
    await page.viewport(360, 740);
    await renderPlayerWithTracks();
    await subtitlesButton.click();
    await openList(1);

    expect(encodingList(1).getByRole("menuitemradio").elements()).not.toEqual(
      [],
    );
    expect(tooSmall()).toEqual([]);
  });

  it.each(SIDES)(
    "in the Subtitles menu with the %s frame rate list",
    async (side) => {
      await page.viewport(360, 740);
      await renderPlayerWithTracks();
      await subtitlesButton.click();
      await frameRateButton(2, side).click();
      await expect.element(frameRateList(2, side)).toBeVisible();

      expect(tooSmall()).toEqual([]);
    },
  );

  it.each(["Subtitle offset", "Font size"] as const)(
    "in the Subtitles menu with the open field of the %s",
    async (setting) => {
      await page.viewport(360, 740);
      await renderPlayerWithTracks();
      await subtitlesButton.click();
      await valueButton(1, setting).click();
      await expect.element(valueField(1, setting)).toBeVisible();

      expect(tooSmall()).toEqual([]);
    },
  );

  it("on a Notice", async () => {
    const harness = await renderPlayer();
    await loadBroken(harness, 1, "sub.unparsable");
    const notice = page.getByRole("alert");
    await expect.element(notice).toBeVisible();

    expect(controls(notice.element())).toHaveLength(3);
    expect(tooSmall()).toEqual([]);
  });

  it("on the mark of a track with a problem", async () => {
    const harness = await renderPlayer();
    await loadBroken(harness, 1, "sub.unparsable");
    await settled();
    await subtitlesButton.click();
    await expect.element(subtitlesMenu).toBeVisible();

    expect(marks(1).getByRole("button").elements()).not.toEqual([]);
    expect(tooSmall()).toEqual([]);
  });
});
