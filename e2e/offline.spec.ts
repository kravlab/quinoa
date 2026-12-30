// The app and the network, with the service worker of the build: after the first
// launch everything works without one (BUILD-7, QA-11), and with one the app asks
// its own origin alone (BUILD-6).
import type { Page, Request } from "@playwright/test";

import type { UiKind } from "../src/core/ui-choice.ts";
import { chooseUi, expectUi } from "./fixtures/app-menu.ts";
import { dismiss } from "./fixtures/controls.ts";
import {
  clickWord,
  htmlDictionaryFiles,
  importDictionaries,
  openDictionarySettings,
  openWithText,
} from "./fixtures/dictionaries.ts";
import { goOffline, untilAppIsStored } from "./fixtures/service-worker.ts";
import { expect, test } from "./fixtures/test.ts";

test.use({ serviceWorkers: "allow" });

/** Launches the app for the first time and imports a dictionary. */
async function launchFirst(page: Page) {
  const dialog = await openDictionarySettings(page);
  const bookname = "Quinoa test: offline";
  const files = htmlDictionaryFiles(bookname, {
    // The picture is on another origin.
    panic: '<p>A sudden fear.<img src="https://example.com/fear.png"></p>',
  });
  await importDictionaries(page, dialog, files, bookname);
  await untilAppIsStored(page);
}

/**
 * Loads the app, which is to be this UI, opens a video with subtitles and gets the
 * article of a Word from the dictionary Worker.
 */
async function expectWholeApp(page: Page, ui: UiKind) {
  await openWithText(page);
  await expectUi(page, ui);
  const panic = await clickWord(page, "panic");
  await expect(panic.getByRole("article")).toHaveText("A sudden fear.");
}

/** Demands the whole app of both UIs, the first being that of the device. */
async function expectBothUis(page: Page, isMobile: boolean) {
  await expectWholeApp(page, isMobile ? "mobile" : "desktop");
  await dismiss(page);
  await chooseUi(page, isMobile ? "Desktop" : "Mobile");
  await expectWholeApp(page, isMobile ? "desktop" : "mobile");
}

test("works with no network after the first launch, in both UIs", async ({
  context,
  page,
  isMobile,
}) => {
  await launchFirst(page);

  await goOffline(context);

  // No page has asked for the files of the second one before.
  await expectBothUis(page, isMobile);
});

test("makes requests to its own origin alone, those of the service worker included", async ({
  context,
  page,
  isMobile,
  baseURL,
}) => {
  const requests: Request[] = [];
  context.on("request", (request) => requests.push(request));

  await launchFirst(page);
  await expectBothUis(page, isMobile);

  const elsewhere = requests
    .map((request) => request.url())
    // Neither leaves the browser: the open video is a blob: URL.
    .filter((url) => !/^(blob|data):/.test(url))
    .filter((url) => new URL(url).origin !== baseURL);
  expect(elsewhere).toEqual([]);
  // The premise: the list has what the service worker downloads.
  const downloads = requests.filter((request) => request.serviceWorker());
  expect(downloads.map((request) => new URL(request.url()).pathname)).toContain(
    "/manifest.webmanifest",
  );
});
