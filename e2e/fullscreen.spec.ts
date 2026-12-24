// Fullscreen of the desktop UI in the real browser, on the production build.
import type { Page } from "@playwright/test";

import { textFile, videoFixture } from "./fixtures/file-dialog.ts";
import { openVideo, slider } from "./fixtures/player.ts";
import { expect, test } from "./fixtures/test.ts";

test.skip(({ isMobile }) => isMobile, "The mobile UI has no player yet.");

/** Whether the whole page is what the browser shows in fullscreen. */
const inFullscreen = (page: Page) =>
  page.evaluate(() => document.fullscreenElement === document.documentElement);

for (const [by, enter] of [
  ["the F key", (page: Page) => page.keyboard.press("KeyF")],
  [
    "the button",
    (page: Page) =>
      page.getByRole("button", { name: "Enter fullscreen" }).click(),
  ],
] as const) {
  test(`enters fullscreen with ${by} and leaves it with F`, async ({
    page,
  }) => {
    await openVideo(page, "timecode.mp4");
    const leave = page.getByRole("button", { name: "Leave fullscreen" });

    await enter(page);

    await expect.poll(() => inFullscreen(page)).toBe(true);
    await expect(leave).toBeVisible();

    await page.keyboard.press("KeyF");

    await expect.poll(() => inFullscreen(page)).toBe(false);
    await expect(
      page.getByRole("button", { name: "Enter fullscreen" }),
    ).toBeVisible();
  });
}

// A key that a test presses reaches the page, but does not set off the browser's
// own exit on Esc. So these two show what the app does with Esc once it gets the
// key; that it asks the browser for it is tested with document-fullscreen.ts.
test("leaves fullscreen on Esc", async ({ page }) => {
  await openVideo(page, "timecode.mp4");
  await page.keyboard.press("KeyF");
  await expect.poll(() => inFullscreen(page)).toBe(true);

  await page.keyboard.press("Escape");

  await expect.poll(() => inFullscreen(page)).toBe(false);
});

test("closes only the Speed menu on Esc in fullscreen", async ({ page }) => {
  await openVideo(page, "timecode.mp4");
  await page.keyboard.press("KeyF");
  await expect.poll(() => inFullscreen(page)).toBe(true);
  await page.getByRole("button", { name: /^Speed:/ }).click();
  await expect(page.getByRole("menu")).toBeVisible();

  await page.keyboard.press("Escape");

  await expect(page.getByRole("menu")).toHaveCount(0);
  // Bounded: leaving fullscreen would take a moment to show.
  await page.waitForTimeout(500);
  expect(await inFullscreen(page)).toBe(true);
});

test("keeps the panel and the Notices usable in fullscreen", async ({
  page,
}) => {
  const dialog = await openVideo(page, "timecode.mp4");
  await page.keyboard.press("KeyF");
  await expect.poll(() => inFullscreen(page)).toBe(true);
  await dialog.willPick(videoFixture("h264-aac.mp4"), textFile("notes.txt"));

  await page.getByRole("button", { name: "Open", exact: true }).click();

  const notice = page.getByRole("status");
  await expect(notice).toContainText("This picked file was ignored: notes.txt");
  await expect(notice).toBeInViewport({ ratio: 1 });
  await expect(slider(page)).toBeInViewport({ ratio: 1 });
  // A click goes through only to what nothing lies over.
  await notice.getByRole("button", { name: "Close" }).click();
  await expect(notice).toHaveCount(0);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.locator("video")).toHaveJSProperty("paused", false);
  expect(await inFullscreen(page)).toBe(true);
});
