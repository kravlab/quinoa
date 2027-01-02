// The decoder of old video formats over an update to a new version of the app, on
// two production builds with the real service worker and storage (BUILD-25). That
// both have the same decoder is the case here.
import { playPause } from "./fixtures/controls.ts";
import { downloadOffered, expectDecoder } from "./fixtures/decoder.ts";
import { replaceFileDialog } from "./fixtures/file-dialog.ts";
import {
  CLOCK,
  clockColour,
  frameWhilePlaying,
  oldVideo,
} from "./fixtures/old-video.ts";
import { countLoads } from "./fixtures/pages.ts";
import { pickVideo } from "./fixtures/player.ts";
import { untilAppIsStored } from "./fixtures/service-worker.ts";
import { expect, test } from "./fixtures/update-server.ts";
import { expectVersion } from "./fixtures/update-steps.ts";

test.use({ serviceWorkers: "allow" });

test("still plays an AVI after an update on a device that has the decoder", async ({
  page,
  server,
}) => {
  const dialog = await replaceFileDialog(page);
  await page.goto("/");
  await untilAppIsStored(page);
  await downloadOffered(page);
  server.release();
  await page.reload();
  await expectVersion(page, "old");

  const loads = countLoads(page);

  await page
    .getByRole("status")
    .getByRole("button", { name: "Reload" })
    .click();

  await expect.poll(loads).toBe(1);
  await expectVersion(page, "new");
  await expectDecoder(page, "present");
  await pickVideo(page, dialog, oldVideo(CLOCK));
  await playPause(page);
  const { at, colour } = await frameWhilePlaying(page);
  expect(colour).toBe(clockColour(at));
});
