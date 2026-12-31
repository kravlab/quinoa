// The app in Chrome on Android, on the production build (QA-15). What it does in
// detail is tested in Chrome on Linux; here every part has to work at all.
import type { Page } from "@playwright/test";

import { closeTunnel } from "../../scripts/android-device.ts";
import { PREVIEW_PORT } from "../../scripts/preview-server.ts";
import { expectUi } from "../fixtures/app-menu.ts";
import {
  chooseAudioTrack,
  playPause,
  showPanel,
  slowDown,
} from "../fixtures/controls.ts";
import {
  htmlDictionaryFiles,
  importDictionaries,
  openDictionarySettings,
  openWithText,
  popUp,
  wordOf,
} from "../fixtures/dictionaries.ts";
import { heardTone } from "../fixtures/heard-tone.ts";
import { expectPaused, openVideo, videoTime } from "../fixtures/player.ts";
import { goOffline, untilAppIsStored } from "../fixtures/service-worker.ts";
import { cuesOf } from "../fixtures/subtitles-menu.ts";
import { expect, test } from "./device-test.ts";

/** Opens a video with subtitles and imports a dictionary with one article. */
async function openAndImport(page: Page) {
  const dialog = await openDictionarySettings(page);
  const bookname = "Quinoa test: Android";
  const files = htmlDictionaryFiles(bookname, {
    panic: "<p>A sudden fear.</p>",
  });
  await importDictionaries(page, dialog, files, bookname);
}

/** Demands the article of that dictionary in the bottom sheet of a tapped Word. */
async function expectArticle(page: Page) {
  await wordOf(page, 1, "panic").tap();
  await expect(popUp(page, "panic").getByRole("article")).toHaveText(
    "A sudden fear.",
  );
}

/** Demands that the open video plays. */
async function expectPlays(page: Page) {
  await playPause(page);
  await expect.poll(() => videoTime(page)).toBeGreaterThan(0.5);
}

test.describe("with no touch emulation", () => {
  // The app picks its UI by the primary pointer (UI-2), which `hasTouch` would
  // make coarse on any device. Without it, the device answers for itself.
  test.use({ hasTouch: false });

  test("starts with the mobile UI of its own accord", async ({ page }) => {
    await page.goto("/");

    await expectUi(page, "mobile");
  });
});

test("opens a video and its SRT picked together through a file input, and plays them", async ({
  page,
}) => {
  const dialog = await openWithText(page);

  // The dialog was that of an <input>: this list is what the browser told of it.
  expect(await dialog.calls()).toEqual([{ multiple: true }]);
  await expect(cuesOf(page, 1)).toHaveText("Do not panic");
  await expectPlays(page);
});

test("shows the article of a tapped Word from an imported dictionary, which a reload keeps", async ({
  page,
}) => {
  await openAndImport(page);

  // Loads the app again, so that the article comes from the storage.
  await openWithText(page);

  await expectArticle(page);
});

test("switches the Audio track of a video that plays, which goes on", async ({
  page,
}) => {
  await openVideo(page, "two-audio.mp4");
  // The 4 s clip then lasts 8 s, which leaves a slow device the time it needs.
  await slowDown(page);
  await playPause(page);
  // The high tone of "English", which the file marks as default (QA-24).
  expect(await heardTone(page)).toBe(1760);

  await showPanel(page);
  await chooseAudioTrack(page, "Russian · Dub");

  await expect.poll(() => heardTone(page)).toBe(440);
  await expectPaused(page, false);
  const now = await videoTime(page);
  await expect.poll(() => videoTime(page)).toBeGreaterThan(now);
});

test.describe("with the service worker", () => {
  test.use({ serviceWorkers: "allow" });

  test("works with no network after the first launch", async ({
    context,
    device,
    page,
  }) => {
    await openAndImport(page);
    await untilAppIsStored(page);

    await goOffline(context);
    // Whatever Playwright may let through on Android has no server to reach.
    await closeTunnel(device, PREVIEW_PORT);

    await openWithText(page);
    await expectUi(page, "mobile");
    await expectPlays(page);
    await expectArticle(page);
  });
});
