// How open tabs go over to a new version of the app, on two production builds with
// the real service worker and storage (QA-12, BUILD-12 to BUILD-14).
import { replaceFileDialog, videoFixture } from "./fixtures/file-dialog.ts";
import { countLoads } from "./fixtures/pages.ts";
import { pickVideo, videoTime } from "./fixtures/player.ts";
import { untilAppIsStored } from "./fixtures/service-worker.ts";
import { expect, test } from "./fixtures/update-server.ts";
import {
  expectResumed,
  expectVersion,
  playSlowly,
  reloadFromServer,
} from "./fixtures/update-steps.ts";

// With the scripts intercepted, Chrome can install the same service worker anew at
// every load once it has taken over, and the tabs then reload without end.
test.use({ serviceWorkers: "allow", guardsWorkers: false });

/** One for each tab: they share the files that the replaced dialog writes. */
const VIDEO = "timecode.mp4";
const OTHER_VIDEO = "h264-aac.mp4";

test("runs the old version until Reload in one tab, which brings the new one to every tab with its Video state", async ({
  page,
  context,
  server,
}) => {
  await page.clock.install();
  const dialog = await replaceFileDialog(page);
  await page.goto("/");
  await untilAppIsStored(page);
  await page.reload();
  await expectVersion(page, "old");
  // The premise: the next launch alone does not bring the Notice.
  await expect(page.getByRole("status")).toHaveCount(0);
  server.release();

  await page.reload();

  const notice = page.getByRole("status");
  await expect(notice).toContainText("New version available.");
  await expectVersion(page, "old");
  // Any other warning would have hidden itself long ago (ERR-6).
  await page.clock.fastForward("01:00");
  await expect(notice).toContainText("New version available.");
  await expect(notice).not.toContainText("pick the video again");
  await pickVideo(page, dialog, videoFixture(VIDEO));
  await expect(notice).toContainText("pick the video again");

  const second = await context.newPage();
  const secondDialog = await replaceFileDialog(second);
  await second.goto("/");
  await expectVersion(second, "old");
  await pickVideo(second, secondDialog, videoFixture(OTHER_VIDEO));
  await playSlowly(second);
  await playSlowly(page);
  const loads = countLoads(page);
  const secondLoads = countLoads(second);
  const seconds = await videoTime(page);
  const secondSeconds = await videoTime(second);

  await notice.getByRole("button", { name: "Reload" }).click();

  await expect.poll(loads).toBe(1);
  await expect.poll(secondLoads).toBe(1);
  await expectVersion(page, "new");
  await expectVersion(second, "new");
  await expectResumed(page, dialog, VIDEO, seconds);
  await expectResumed(second, secondDialog, OTHER_VIDEO, secondSeconds);
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("saves an old tab and reloads it as soon as a page of the new version opens the storage", async ({
  page,
  context,
  server,
}) => {
  const dialog = await replaceFileDialog(page);
  await page.goto("/");
  await untilAppIsStored(page);
  server.release();
  await page.reload();
  // The new version waits, so that the old tab can go over to it at once.
  await expect(page.getByRole("status")).toContainText("New version available");
  await pickVideo(page, dialog, videoFixture(VIDEO));
  const second = await context.newPage();
  await second.goto("/");
  await expectVersion(second, "old");
  await playSlowly(page);
  const loads = countLoads(page);
  const seconds = await videoTime(page);

  await reloadFromServer(second);

  await expect.poll(loads).toBe(1);
  await expectVersion(page, "new");
  await expectResumed(page, dialog, VIDEO, seconds);
});
