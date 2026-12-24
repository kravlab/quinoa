// A video that breaks while the real engine plays it (PLAY-19, PLAY-24).
import type { Page } from "@playwright/test";

import { videoFixture } from "./fixtures/file-dialog.ts";
import { loggedError } from "./fixtures/logged.ts";
import { openVideo, slider, videoTime } from "./fixtures/player.ts";
import { expect, test } from "./fixtures/test.ts";

test.skip(({ isMobile }) => isMobile, "The mobile UI has no player yet.");

/** How the app logs a video that broke, with the error of its element. */
const LOGGED_PLAY_FAILED = loggedError("play.failed", /MediaError \(/);

/**
 * Opens the video that is cut off and plays it until it breaks, a little before
 * the first second.
 */
async function breakPlayback(page: Page) {
  const dialog = await openVideo(page, "truncated.mp4");
  await page.keyboard.press("Space");
  await expect(page.getByRole("alert")).toBeVisible();
  return dialog;
}

/** The time of the slider in seconds, which is the position of the session. */
const sliderTime = async (page: Page) =>
  Number(await slider(page).inputValue()) / 1000;

test("says inline that playback failed, and keeps the panel and position", async ({
  page,
  guard,
}) => {
  guard.allow(LOGGED_PLAY_FAILED);

  await breakPlayback(page);

  const alert = page.getByRole("alert");
  await expect(alert).toHaveCount(1);
  await expect(alert).toContainText("Playback of this video failed.");
  await expect(alert.getByRole("button")).toHaveText(["Retry", "Open file"]);
  // No Notice: neither a second alert nor a warning.
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeVisible();
  await expect(page.locator("video")).toHaveJSProperty("paused", true);
  const brokeAt = await videoTime(page);
  expect(brokeAt).toBeGreaterThan(0.5);
  expect(await sliderTime(page)).toBeCloseTo(brokeAt, 1);
});

test("reopens the video paused where it broke on Retry", async ({
  page,
  guard,
}) => {
  guard.allow(LOGGED_PLAY_FAILED);
  await breakPlayback(page);
  const brokeAt = await videoTime(page);

  await page.getByRole("button", { name: "Retry" }).click();

  await expect(page.getByRole("alert")).toHaveCount(0);
  const video = page.locator("video");
  // A new element: the broken one keeps its error.
  await expect(video).toHaveJSProperty("error", null);
  await expect(video).toHaveJSProperty("paused", true);
  await expect.poll(() => videoTime(page)).toBeCloseTo(brokeAt, 2);
  expect(await sliderTime(page)).toBeCloseTo(brokeAt, 1);
});

// Played from where it broke, the video breaks again at once; from the start it
// plays.
test("reopens at the start on Retry after Stop, and plays again", async ({
  page,
  guard,
}) => {
  guard.allow(LOGGED_PLAY_FAILED);
  await breakPlayback(page);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect.poll(() => sliderTime(page)).toBe(0);

  await page.getByRole("button", { name: "Retry" }).click();

  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.locator("video")).toHaveJSProperty("currentTime", 0);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(() => videoTime(page)).toBeGreaterThan(0.3);
});

test("opens another video from the alert, which then goes", async ({
  page,
  guard,
}) => {
  guard.allow(LOGGED_PLAY_FAILED);
  const dialog = await breakPlayback(page);
  await dialog.willPick(videoFixture("h264-aac.mp4"));

  await page
    .getByRole("alert")
    .getByRole("button", { name: "Open file" })
    .click();

  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:00 of 0:02");
  await expect(page.locator("video")).toHaveJSProperty("error", null);
});
