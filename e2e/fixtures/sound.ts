// The sound of the app, all of which the desktop UI sets. The mobile UI only mutes:
// the hardware keys of the device have its volume (PLAY-8).
import type { Page } from "@playwright/test";

import { onPhone } from "./device.ts";
import { expect } from "./test.ts";

/** The slider that the desktop UI alone has. */
const volumeSlider = (page: Page) =>
  page.getByRole("slider", { name: "Volume" });

/** Makes the sound another one than that of the first start. */
export async function changeSound(page: Page) {
  if (onPhone()) {
    return page.getByRole("button", { name: "Mute", exact: true }).tap();
  }
  await volumeSlider(page).fill("0.4");
  await page.keyboard.press("KeyM");
}

/** The sound after `changeSound`, as the app stores it: null is no volume set. */
export const storedSound = () => ({
  volume: onPhone() ? null : 0.4,
  muted: true,
});

/** Demands the sound of `changeSound`, of the video and in the control panel. */
export async function expectChangedSound(page: Page) {
  const video = page.locator("video");
  await expect(video).toHaveJSProperty("muted", true);
  await expect(video).toHaveJSProperty("volume", onPhone() ? 1 : 0.4);
  await expect(
    page.getByRole("button", { name: "Unmute", exact: true }),
  ).toBeVisible();
  if (!onPhone()) await expect(volumeSlider(page)).toHaveValue("0.4");
}
