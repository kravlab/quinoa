// The decoder of old video formats and the network, on the production build: once
// downloaded it works with none (BUILD-7, QA-30), and a download without one says
// so and can be repeated (OPEN-19, SEAM-13).
import type { Page } from "@playwright/test";

import { t } from "../src/ui/shared/messages.ts";
import { playPause } from "./fixtures/controls.ts";
import {
  downloadButton,
  downloadOffered,
  emptyArea,
  expectDecoder,
} from "./fixtures/decoder.ts";
import { replaceFileDialog, type FileDialog } from "./fixtures/file-dialog.ts";
import { heardTone } from "./fixtures/heard-tone.ts";
import { loggedError } from "./fixtures/logged.ts";
import {
  CLOCK,
  clockColour,
  frameWhilePlaying,
  oldVideo,
} from "./fixtures/old-video.ts";
import { pickVideo, videoTime } from "./fixtures/player.ts";
import { goOffline, untilAppIsStored } from "./fixtures/service-worker.ts";
import { expect, test } from "./fixtures/test.ts";

/** Opens the clock clip and demands that it plays, with picture and sound. */
async function expectClockPlays(page: Page, dialog: FileDialog) {
  await pickVideo(page, dialog, oldVideo(CLOCK));
  await playPause(page);
  expect(await heardTone(page)).toBe(440);
  const { at, colour } = await frameWhilePlaying(page);
  expect(colour).toBe(clockColour(at));
  await expect.poll(() => videoTime(page)).toBeGreaterThan(at + 0.5);
}

test.describe("with the service worker", () => {
  test.use({ serviceWorkers: "allow" });

  test("plays an AVI with no network once the decoder is downloaded, also after a reload", async ({
    context,
    page,
    guard,
  }) => {
    // Chrome asks for the icon of the page again once a video plays, past the
    // service worker while that does not control the page yet.
    guard.allow(
      /^console error: Failed to load resource: net::ERR_INTERNET_DISCONNECTED \([^ ]*\/assets\/icon-[\w-]+\.svg\)$/,
    );
    const dialog = await replaceFileDialog(page);
    await page.goto("/");
    await untilAppIsStored(page);
    await downloadOffered(page);

    await goOffline(context);

    await expectClockPlays(page, dialog);
    await page.reload();
    // The answers of the dialog do not survive the reload, but the next ones do.
    await expectClockPlays(page, dialog);
  });
});

test("says that the decoder cannot be downloaded with no network, and downloads it when asked again", async ({
  context,
  page,
  guard,
}) => {
  guard.allow(
    loggedError("app.decoder-not-downloaded", /DecoderDownloadError: /),
  );
  // Chrome's own report of each file of the decoder that it did not get.
  guard.allow(
    /^console error: Failed to load resource: net::ERR_INTERNET_DISCONNECTED \([^ ]*\/assets\/libav-[^ ]*\)$/,
  );
  // No network for the decoder alone: the app may still be loading the rest.
  const decoderFiles = "**/assets/libav-*";
  await context.route(decoderFiles, (route) =>
    route.abort("internetdisconnected"),
  );
  await page.goto("/");

  await downloadButton(emptyArea(page)).click();

  const notice = page.getByRole("alert");
  await expect(notice).toContainText(t("code.app.decoder-not-downloaded"));
  await expectDecoder(page, "absent");

  await context.unroute(decoderFiles);
  await downloadButton(notice).click();

  await expect(notice).toHaveCount(0);
  await expectDecoder(page, "present");
});
