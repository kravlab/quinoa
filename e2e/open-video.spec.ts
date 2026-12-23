// Opening and playing a video, and the Notices around it, on the production build
// with the real engine under the production headers.
import type { Page } from "@playwright/test";

import {
  replaceFileDialog,
  textFile,
  videoFixture,
} from "./fixtures/file-dialog.ts";
import { expect, test } from "./fixtures/test.ts";

test.skip(({ isMobile }) => isMobile, "The mobile UI has no player yet.");

/** The time slider, whose value text is what the panel says about the time. */
const slider = (page: Page) =>
  page.getByRole("slider", { name: "Playback position" });

/** Loads the app and opens a fixture through the button of the empty area. */
async function openVideo(page: Page, name: string) {
  const dialog = await replaceFileDialog(page);
  await page.goto("/");
  await dialog.willPick(videoFixture(name));
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(slider(page)).toBeVisible();
  return dialog;
}

test("opens a picked video paused at 0 and plays it to the end", async ({
  page,
}) => {
  const dialog = await openVideo(page, "h264-aac.mp4");

  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:00 of 0:02");
  expect(await dialog.calls()).toEqual([{ multiple: true }]);

  await page.getByRole("button", { name: "Play", exact: true }).click();

  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:02 of 0:02");
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeVisible();
});

// The CSP forbids a style attribute, and a video that lost its size that way
// would be shown at the 160 by 90 of the file.
test("shows the picture over the whole video area", async ({ page }) => {
  await openVideo(page, "h264-aac.mp4");

  const video = page.locator("video");
  await expect(video).toHaveJSProperty("videoWidth", 160);
  const area = await page.locator(".video-area").boundingBox();
  expect(area?.height).toBeGreaterThan(90);
  expect(await video.boundingBox()).toEqual(area);
});

test("moves the video to the time the slider is clicked at", async ({
  page,
}) => {
  await openVideo(page, "timecode.mp4");
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:00 of 0:05");

  // In the middle, which is where a click without a position lands.
  await slider(page).click();

  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:02 of 0:05");
  // Close to it: the pixel clicked decides the exact time.
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime),
    )
    .toBeCloseTo(2.5, 1);
});

test("plays and pauses the video with Space", async ({ page }) => {
  await openVideo(page, "timecode.mp4");
  const video = page.locator("video");

  await page.keyboard.press("Space");

  await expect(video).toHaveJSProperty("paused", false);
  await expect(slider(page)).not.toHaveAttribute(
    "aria-valuetext",
    "0:00 of 0:05",
  );

  await page.keyboard.press("Space");

  await expect(video).toHaveJSProperty("paused", true);
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeVisible();
});

test("changes nothing when the dialog is closed, and opens with the next one", async ({
  page,
}) => {
  const dialog = await replaceFileDialog(page);
  await page.goto("/");
  await dialog.willCancel();
  const openFile = page.getByRole("button", { name: "Open file" });

  await openFile.click();
  await expect.poll(() => dialog.calls()).toHaveLength(1);
  await dialog.willPick(videoFixture("h264-aac.mp4"));
  await openFile.click();

  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:00 of 0:02");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

const badPicks = {
  "no video": [textFile("notes.txt")],
  "two videos": [videoFixture("h264-aac.mp4"), videoFixture("vp9-opus.webm")],
};

/** How the app logs a pick without a single video, which it does as an error. */
const LOGGED_NO_SINGLE_VIDEO =
  /^console error: open\.no-single-video \{level: error, params: Object\} \(/;

for (const [what, files] of Object.entries(badPicks)) {
  test(`keeps the open video where it was on a pick of ${what}`, async ({
    page,
    guard,
  }) => {
    guard.allow(LOGGED_NO_SINGLE_VIDEO);
    const dialog = await openVideo(page, "timecode.mp4");
    await slider(page).click();
    await expect(slider(page)).toHaveAttribute(
      "aria-valuetext",
      "0:02 of 0:05",
    );
    await dialog.willPick(...files);

    await page.getByRole("button", { name: "Open", exact: true }).click();

    const notice = page.getByRole("alert");
    await expect(notice).toContainText(
      "The picked files contain no video or more than one. Pick exactly one video.",
    );
    await notice.getByRole("button", { name: "Close" }).click();
    await expect(notice).toHaveCount(0);
    await expect(slider(page)).toHaveAttribute(
      "aria-valuetext",
      "0:02 of 0:05",
    );
  });
}

/** What the user reads about the fixture that is no video. */
const CANNOT_OPEN =
  "“not-a-video.mp4” cannot be opened: the browser does not support its format.";

/** How the app logs that failure, with its cause. */
const LOGGED_CANNOT_OPEN =
  /^console error: open\.video-cannot-open \{level: error, params: Object\} VideoOpenError: The video cannot be opened: unsupported\n/;

test("says inline and in a Notice why a file did not open, until a video does", async ({
  page,
  guard,
}) => {
  guard.allow(LOGGED_CANNOT_OPEN);
  const dialog = await replaceFileDialog(page);
  await page.goto("/");
  await dialog.willPick(videoFixture("not-a-video.mp4"));
  const openFile = page
    .locator(".empty")
    .getByRole("button", { name: "Open file" });

  await openFile.click();

  await expect(page.getByRole("alert")).toContainText(CANNOT_OPEN);
  await expect(page.getByRole("paragraph")).toHaveText(CANNOT_OPEN);

  await dialog.willPick(videoFixture("h264-aac.mp4"));
  await openFile.click();

  await expect(slider(page)).toBeVisible();
  await expect(page.getByText(CANNOT_OPEN)).toHaveCount(0);
});

test("keeps the open video when another cannot be opened, and picks again from the Notice", async ({
  page,
  guard,
}) => {
  guard.allow(LOGGED_CANNOT_OPEN);
  const dialog = await openVideo(page, "timecode.mp4");
  await dialog.willPick(videoFixture("not-a-video.mp4"));

  await page.getByRole("button", { name: "Open", exact: true }).click();

  const notice = page.getByRole("alert");
  await expect(notice).toContainText(CANNOT_OPEN);
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:00 of 0:05");

  await dialog.willPick(videoFixture("h264-aac.mp4"));
  await notice.getByRole("button", { name: "Open file" }).click();

  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:00 of 0:02");
  await expect(notice).toHaveCount(0);
});

test("opens the video and warns about the other picked file", async ({
  page,
}) => {
  const dialog = await replaceFileDialog(page);
  await page.goto("/");
  await dialog.willPick(videoFixture("h264-aac.mp4"), textFile("notes.txt"));

  await page.getByRole("button", { name: "Open file" }).click();

  await expect(page.getByRole("status")).toContainText(
    "This picked file was ignored: notes.txt",
  );
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:00 of 0:02");
});

/** Fails in the page with `message`, where nothing catches it. */
function plantUncaughtError(page: Page, message: string) {
  // From a timer: thrown in evaluate() itself, it would fail the call instead.
  return page.evaluate((message) => {
    setTimeout(() => {
      throw new Error(message);
    });
  }, message);
}

/** The browser's report of an error planted above, and the app's own log. */
const PLANTED = [
  /^uncaught error: planted \w+$/,
  /^console error: app\.unexpected-error \{level: error, params: Object\} Error: planted \w+\n/,
];

test("shows one Notice for a series of uncaught errors and keeps working", async ({
  page,
  guard,
}) => {
  PLANTED.forEach((pattern) => guard.allow(pattern));
  const logged: string[] = [];
  page.on("console", (message) => {
    if (message.text().startsWith("app.unexpected-error")) {
      logged.push(message.text());
    }
  });
  const dialog = await replaceFileDialog(page);
  await page.goto("/");
  await expect(page.locator("main")).toBeVisible();

  await plantUncaughtError(page, "planted first");
  await plantUncaughtError(page, "planted second");

  // Both have been taken in, so a second Notice would be there by now.
  await expect.poll(() => logged).toHaveLength(2);
  await expect(page.getByRole("alert")).toHaveCount(1);
  await expect(page.getByRole("alert")).toContainText("Something went wrong.");
  await dialog.willPick(videoFixture("h264-aac.mp4"));
  await page.getByRole("button", { name: "Open file" }).click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:02 of 0:02");
});

test("reloads the page on Reload of an unexpected error", async ({
  page,
  guard,
}) => {
  PLANTED.forEach((pattern) => guard.allow(pattern));
  await openVideo(page, "h264-aac.mp4");
  await plantUncaughtError(page, "planted once");

  const reloaded = page.waitForEvent("load");
  await page.getByRole("alert").getByRole("button", { name: "Reload" }).click();

  await reloaded;
  // A new start: no video is open.
  await expect(page.getByRole("button", { name: "Open file" })).toBeVisible();
});
