// What the tests of the player do to reach an open video.
import type { Page } from "@playwright/test";

import { onPhone } from "./device.ts";
import {
  replaceFileDialog,
  videoFixture,
  type FileDialog,
  type TestFile,
} from "./file-dialog.ts";
import { expect } from "./test.ts";

/** The time slider, whose value text is what the panel says about the time. */
export const slider = (page: Page) =>
  page.getByRole("slider", { name: "Playback position" });

/** Clicks the time slider at this part of the way from its start to its end. */
export async function clickTime(page: Page, part: number) {
  const box = await slider(page).boundingBox();
  await slider(page).click({
    position: { x: box!.width * part, y: box!.height / 2 },
  });
}

/** Where the <video> element of the open video is, in seconds. */
export const videoTime = (page: Page) =>
  page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime);

/** Demands that the video is paused, or that it plays. */
export const expectPaused = (page: Page, paused: boolean) =>
  expect(page.locator("video")).toHaveJSProperty("paused", paused);

/**
 * Gives the window the 16:9 of the clips, so that their picture is the whole
 * <video>. The one of the desktop project has it; a phone is turned on its side.
 */
export async function fitWindowToPicture(page: Page) {
  if (onPhone()) await page.setViewportSize({ width: 768, height: 432 });
}

/**
 * Picks `video`, with `others` together with it, in a page that has loaded the
 * app, through the button of the empty area.
 */
export async function pickVideo(
  page: Page,
  dialog: FileDialog,
  video: TestFile,
  ...others: TestFile[]
) {
  await dialog.willPick(video, ...others);
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(slider(page)).toBeVisible();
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
  await pickVideo(page, dialog, videoFixture(name), ...others);
  return dialog;
}
