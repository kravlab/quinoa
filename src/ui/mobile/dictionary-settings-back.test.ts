// What the system Back action closes while the dictionary settings of the mobile UI
// are open or once they have gone (UI-12), on the CloseWatcher of the browser.
import { tick } from "svelte";
import { describe, expect, it } from "vitest";

import {
  openSettings,
  settings,
} from "../shared/testing/dictionary-settings.ts";
import { encodingButton, encodingList } from "../shared/testing/encoding.ts";
import {
  panelShown,
  pass,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import { button } from "../shared/testing/locators.ts";
import { subtitlesButton } from "../shared/testing/subtitles-menu.ts";
import { loadBroken } from "../shared/testing/track-marks.ts";
import { popUp, popUpButton } from "../shared/testing/translation-pop-up.ts";
import { systemBack, watchBelow } from "./testing/back.ts";
import {
  renderPlayer,
  renderPlayerWithTracks,
} from "./testing/render-mobile.ts";
import { openSheet, renderWithCues } from "./testing/sheet.ts";

/** Every open menu and list of the control panel, behind the settings too. */
const menus = () => [
  ...document.querySelectorAll("[role='menu'], [role='dialog']"),
];

/**
 * Opens the settings from the pop-up of a Word. A user does it with taps, and the
 * browser needs these: one Back closes all that opened without any.
 */
async function openFromSheet(): Promise<void> {
  await openSheet();
  await popUpButton("Connect a dictionary").click();
  await expect.element(settings).toBeVisible();
}

describe("Back with the dictionary settings open", () => {
  it("closes them, and only them (UI-12)", async () => {
    await renderWithCues();
    const reachedBelow = watchBelow();
    await openFromSheet();

    await systemBack();

    await expect.poll(() => settings.elements()).toEqual([]);
    expect(popUp.elements()).toEqual([]);
    expect(reachedBelow()).toBe(false);

    await systemBack();
    await expect.poll(reachedBelow).toBe(true);
  });

  it.each([
    ["the Speed menu", () => button("Speed: 1×").click()],
    [
      "the Subtitles menu and its list",
      async () => {
        await subtitlesButton.click();
        await encodingButton(1).click();
      },
    ],
  ])("leaves nothing of %s, which they closed", async (_menu, openMenu) => {
    const harness = await renderPlayerWithTracks();
    const reachedBelow = watchBelow();
    await openMenu();
    expect(menus()).not.toEqual([]);

    await openSettings(harness);
    expect(menus()).toEqual([]);

    await systemBack();
    await expect.poll(() => settings.elements()).toEqual([]);
    expect(reachedBelow()).toBe(false);
    await systemBack();
    await expect.poll(reachedBelow).toBe(true);
  });
});

describe("Back that closes the settings while the video plays behind", () => {
  useFakeTime();

  it("is input: the panel has its full time after it (PLAY-10)", async () => {
    const harness = await renderPlayer(100_000);
    await harness.engine.play();
    await tick();
    await openSettings(harness);
    await pass(2_500);

    await systemBack();
    await tick();
    expect(settings.elements()).toEqual([]);

    await pass(2_900);
    expect(panelShown()).toBe(true);
    await pass(100);
    expect(panelShown()).toBe(false);
  });

  it("does not bring back a panel that is hidden (PLAY-10)", async () => {
    const harness = await renderPlayer(100_000);
    await harness.engine.play();
    await tick();
    await pass(3_000);
    expect(panelShown()).toBe(false);
    await openSettings(harness);

    await systemBack();
    await tick();
    expect(settings.elements()).toEqual([]);

    expect(panelShown()).toBe(false);
  });
});

describe("Back after the dictionary settings were closed in another way", () => {
  it("goes on past them (UI-12)", async () => {
    await renderWithCues();
    const reachedBelow = watchBelow();
    await openFromSheet();
    await settings.getByRole("button", { name: "Back", exact: true }).click();
    await expect.poll(() => settings.elements()).toEqual([]);

    await systemBack();

    await expect.poll(reachedBelow).toBe(true);
  });
});

describe("Change encoding of a Notice over the dictionary settings", () => {
  it("closes them, and Back closes the list that is in sight then (ERR-12)", async () => {
    const harness = await renderPlayer();
    await openSettings(harness);
    await loadBroken(harness, 1, "sub.wrong-encoding");

    await button("Change encoding").click();

    await expect.element(encodingList(1)).toBeVisible();
    expect(settings.elements()).toEqual([]);
    expect(encodingList(1).element().contains(document.activeElement)).toBe(
      true,
    );

    await systemBack();
    await expect.poll(() => encodingList(1).elements()).toEqual([]);
  });
});
