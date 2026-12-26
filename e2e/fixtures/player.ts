// What the tests of the player do to reach an open video.
import type { Page } from "@playwright/test";

import { onPhone } from "./device.ts";
import {
  replaceFileDialog,
  videoFixture,
  type TestFile,
} from "./file-dialog.ts";
import { expect } from "./test.ts";

/** The time slider, whose value text is what the panel says about the time. */
export const slider = (page: Page) =>
  page.getByRole("slider", { name: "Playback position" });

/** Where the <video> element of the open video is, in seconds. */
export const videoTime = (page: Page) =>
  page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime);

/**
 * Gives the window the 16:9 of the clips, so that their picture is the whole
 * <video>. The one of the desktop project has it; a phone is turned on its side.
 */
export async function fitWindowToPicture(page: Page) {
  if (onPhone()) await page.setViewportSize({ width: 768, height: 432 });
}

/**
 * Loads the app and opens a fixture through the button of the empty area, with
 * `others` picked together with it.
 */
export async function openVideo(
  page: Page,
  name: string,
  ...others: TestFile[]
) {
  const dialog = await replaceFileDialog(page);
  await page.goto("/");
  await dialog.willPick(videoFixture(name), ...others);
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(slider(page)).toBeVisible();
  return dialog;
}
