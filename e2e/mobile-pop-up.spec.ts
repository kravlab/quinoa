// The Translation pop-up of the mobile UI, a bottom sheet, under real touches on
// the production build (POP-18, POP-19, POP-25, UI-12).
import type { Page } from "@playwright/test";

import { dismiss, playPause } from "./fixtures/controls.ts";
import {
  clickWord,
  htmlDictionaryFiles,
  importDictionaries,
  openDictionarySettings,
  openWithText,
  popUp,
  wordOf,
} from "./fixtures/dictionaries.ts";
import { slider, videoTime } from "./fixtures/player.ts";
import { putFinger } from "./fixtures/pointer.ts";
import { boxOf } from "./fixtures/subtitle-text.ts";
import { expect, test } from "./fixtures/test.ts";

test.skip(({ isMobile }) => !isMobile, "The desktop UI has no bottom sheet.");

/** Demands that the video is paused, or that it plays. */
const expectPaused = (page: Page, paused: boolean) =>
  expect(page.locator("video")).toHaveJSProperty("paused", paused);

test("a tap on a Word opens the sheet at the bottom edge, in the lower half, with Track 1 above it", async ({
  page,
}) => {
  const dialog = await openDictionarySettings(page);
  // An article that is far longer than the screen.
  const bookname = "Quinoa test: long";
  const long = "<p>A sudden fear.</p>".repeat(100);
  const files = htmlDictionaryFiles(bookname, { panic: long });
  await importDictionaries(page, dialog, files, bookname);
  const screen = await boxOf(page.getByRole("main"));

  const sheet = await clickWord(page, "panic");

  await expect(sheet.getByRole("article")).toBeVisible();
  // Over the control panel, which is there while the video is paused.
  await expect(slider(page)).toBeAttached();
  const box = await boxOf(sheet);
  expect(box.bottom).toBeCloseTo(screen.bottom, 0);
  expect(box.width).toBeCloseTo(screen.width, 0);
  expect(box.height).toBeLessThanOrEqual(screen.height / 2);
  await expect
    .poll(async () => (await boxOf(wordOf(page, 1, "panic"))).bottom)
    .toBeLessThanOrEqual(box.y);

  // Track 1 still takes taps where it is now.
  await wordOf(page, 1, "Do").tap();
  await expect(popUp(page, "Do")).toBeVisible();
});

/** Swipes the open sheet of `word` down with a finger on its title. */
async function swipeDown(page: Page, word: string) {
  const title = await boxOf(popUp(page, word).getByRole("heading"));
  const x = title.x + title.width / 2;
  const finger = await putFinger(page, { x, y: title.y + title.height / 2 });
  await finger.moveTo({ x, y: page.viewportSize()!.height - 10 });
  await finger.lift();
}

for (const [how, close] of [
  [
    "a tap outside it",
    (page: Page) =>
      page.getByTestId("video-area").tap({ position: { x: 10, y: 10 } }),
  ],
  ["a swipe down", swipeDown],
  ["the system Back action", dismiss],
] as const) {
  test(`${how} closes the sheet, and the video plays on`, async ({ page }) => {
    await openWithText(page);
    await playPause(page);
    await expect.poll(() => videoTime(page)).toBeGreaterThan(0.3);
    await wordOf(page, 1, "panic").tap();
    await expect(popUp(page, "panic")).toBeVisible();
    await expectPaused(page, true);
    const pausedAt = await videoTime(page);

    await close(page, "panic");

    await expect(popUp(page, "panic")).toHaveCount(0);
    await expectPaused(page, false);
    await expect.poll(() => videoTime(page)).toBeGreaterThan(pausedAt);
  });
}
