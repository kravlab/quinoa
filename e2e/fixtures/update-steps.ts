// What the tests of the update do with a page and look at in it (QA-12).
import type { Page } from "@playwright/test";

import { chooseInAppMenu } from "./app-menu.ts";
import { playPause, slowDown } from "./controls.ts";
import { videoFixture, type FileDialog } from "./file-dialog.ts";
import { loggedError } from "./logged.ts";
import { NEW_VERSION } from "./new-version.ts";
import { countLoads } from "./pages.ts";
import { pickVideo, videoTime } from "./player.ts";
import { expect } from "./test.ts";

/** Chrome's own message about a script that a page does not get. */
export const NOT_LOADED =
  /^console error: Failed to load resource: (net::ERR_FAILED|the server responded with a status of 404) /;

/**
 * What a page reports whose UI is gone with the old version. Its log has it, but the
 * page does not show it, as it is about to go.
 */
export const MISSING_UI = [
  NOT_LOADED,
  /^uncaught error: Failed to fetch dynamically imported module: \S+$/,
  loggedError(
    "app.unexpected-error",
    /TypeError: Failed to fetch dynamically imported module: /,
  ),
];

/**
 * Demands that About shows the old version of the app, or the new one. The page
 * comes to the front, as Chrome draws those behind it only once a second.
 */
export async function expectVersion(page: Page, version: "old" | "new") {
  await page.bringToFront();
  await chooseInAppMenu(page, "About");
  const about = page.getByRole("region", { name: "About" });
  await expect(about).toContainText("Build version");
  await expect(about).toContainText(
    version === "new" ? NEW_VERSION : /[0-9a-f]{40}/,
  );
  await page.keyboard.press("Escape");
  await expect(about).toHaveCount(0);
}

/**
 * Loads the app past the service worker, as Shift and the reload button of the
 * browser do. It is how a page comes to run the version of the server while the
 * service worker still gives every other page the one before.
 */
export async function reloadFromServer(page: Page) {
  const loads = countLoads(page);
  const session = await page.context().newCDPSession(page);
  await session.send("Page.reload", { ignoreCache: true });
  await expect.poll(loads).toBe(1);
  await session.detach();
}

/**
 * Plays the open video at half its speed. What is stored of it then lags behind,
 * as the position is written only every 5 s (STORE-11).
 */
export async function playSlowly(page: Page) {
  await slowDown(page);
  await playPause(page);
  await expect.poll(() => videoTime(page)).toBeGreaterThan(0.2);
}

/** Picks the video again and demands the state it had when it was at `seconds`. */
export async function expectResumed(
  page: Page,
  dialog: FileDialog,
  name: string,
  seconds: number,
) {
  await pickVideo(page, dialog, videoFixture(name));
  await expect(page.locator("video")).toHaveJSProperty("playbackRate", 0.5);
  await expect.poll(() => videoTime(page)).toBeGreaterThanOrEqual(seconds);
}
