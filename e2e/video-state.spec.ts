// What Quinoa remembers of a video and of the sound, on the production build
// with the real storage, hasher and page events.
import type { Page } from "@playwright/test";

import {
  textFile,
  videoFixture,
  type FileDialog,
  type TestFile,
} from "./fixtures/file-dialog.ts";
import { openVideo, slider, videoTime } from "./fixtures/player.ts";
import { srt } from "./fixtures/subtitle-text.ts";
import {
  cuesOf,
  openMenu,
  openTracks,
  rowButton,
  trackRow,
} from "./fixtures/subtitles-menu.ts";
import { expect, test } from "./fixtures/test.ts";

test.skip(({ isMobile }) => isMobile, "The mobile UI has no player yet.");

/**
 * The contents of the records in one object store of the app's database, read
 * beside the app: a test waits for a write by what has arrived there.
 */
const storedIn = (page: Page, store: "app-settings" | "video-states") =>
  page.evaluate(async (store) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("quinoa");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<{ record: { content: unknown } }[]>(
      (resolve, reject) => {
        const request = db.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      },
    );
    db.close();
    return rows.map(({ record }) => record.content);
  }, store);

/** Reloads the page and picks `video` alone, with the answers that needs. */
async function reopenAfterReload(
  page: Page,
  dialog: FileDialog,
  video: TestFile,
) {
  await page.reload();
  await dialog.willPick(video);
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(slider(page)).toBeVisible();
}

test("restores all of a video that is opened again under another name", async ({
  page,
}) => {
  const dialog = await openTracks(
    page,
    textFile("timecode.srt", srt([0, 6, "Bottom text"])),
    textFile("second.srt", srt([0, 6, "Top text"])),
  );
  await rowButton(page, 1, "Increase subtitle offset").click();
  await rowButton(page, 1, "Increase font size").click();
  await trackRow(page, 1)
    .getByRole("button", { name: /^Source frame rate: / })
    .click();
  await page.getByRole("menuitemradio", { name: "25", exact: true }).click();
  await trackRow(page, 2)
    .getByRole("button", { name: /^Encoding: / })
    .click();
  await page
    .getByRole("menuitemradio", { name: "windows-1252", exact: true })
    .click();
  await rowButton(page, 2, "Show").click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Speed:/ }).click();
  await page.getByRole("menuitemradio", { name: "1.5×" }).click();
  await page.getByRole("slider", { name: "Volume" }).fill("0.4");
  await page.keyboard.press("KeyM");
  // A click without a position lands in the middle of the 5 s.
  await slider(page).click();
  await expect
    .poll(() => storedIn(page, "video-states"))
    .toMatchObject([
      {
        speed: 1.5,
        positionMs: expect.closeTo(2500, -2),
        tracks: {
          1: { offsetMs: 100, fontSizePercent: 5.5 },
          2: { encoding: "windows-1252", visible: false },
        },
      },
    ]);
  await expect
    .poll(() => storedIn(page, "app-settings"))
    .toMatchObject([{ volume: 0.4, muted: true }]);

  await reopenAfterReload(page, dialog, {
    ...videoFixture("timecode.mp4"),
    name: "renamed.mp4",
  });

  const video = page.locator("video");
  await expect.poll(() => videoTime(page)).toBeCloseTo(2.5, 1);
  await expect(video).toHaveJSProperty("paused", true);
  await expect(video).toHaveJSProperty("playbackRate", 1.5);
  await expect(video).toHaveJSProperty("muted", true);
  await expect(video).toHaveJSProperty("volume", 0.4);
  await expect(page.getByRole("slider", { name: "Volume" })).toHaveValue("0.4");
  await expect(cuesOf(page, 1)).toHaveText(["Bottom text"]);
  await expect(cuesOf(page, 2)).toHaveCount(0);
  await openMenu(page);
  for (const [track, texts] of [
    [1, ["timecode.srt", "+0.1 s", "5.5 %", "Source frame rate: 25"]],
    [2, ["second.srt", "+0.0 s", "5.0 %", "Encoding: windows-1252"]],
  ] as const) {
    for (const text of texts) {
      await expect(
        trackRow(page, track).getByText(text, { exact: true }),
      ).toBeVisible();
    }
  }
  await expect(rowButton(page, 1, "Show")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(rowButton(page, 2, "Show")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});

test("opens another video as a new one, with the same sound", async ({
  page,
}) => {
  const dialog = await openVideo(
    page,
    "timecode.mp4",
    textFile("timecode.srt", srt([0, 6, "Bottom text"])),
  );
  await expect(page.getByTestId("track-1")).toBeAttached();
  await page.getByRole("button", { name: /^Speed:/ }).click();
  await page.getByRole("menuitemradio", { name: "1.5×" }).click();
  await page.getByRole("slider", { name: "Volume" }).fill("0.4");
  await slider(page).click();
  await expect
    .poll(() => storedIn(page, "video-states"))
    .toMatchObject([{ speed: 1.5, positionMs: expect.closeTo(2500, -2) }]);
  await expect
    .poll(() => storedIn(page, "app-settings"))
    .toMatchObject([{ volume: 0.4 }]);

  await reopenAfterReload(page, dialog, videoFixture("h264-aac.mp4"));

  const video = page.locator("video");
  await expect(video).toHaveJSProperty("currentTime", 0);
  await expect(video).toHaveJSProperty("paused", true);
  await expect(video).toHaveJSProperty("playbackRate", 1);
  // The sound belongs to the app, not to a video.
  await expect(video).toHaveJSProperty("volume", 0.4);
  await openMenu(page);
  await expect(rowButton(page, 1, "Pick file")).toBeVisible();
  await expect(rowButton(page, 1, "Unload")).toHaveCount(0);
  await expect(rowButton(page, 2, "Unload")).toHaveCount(0);
});

test("comes back near where it was after a reload while it plays", async ({
  page,
}) => {
  const dialog = await openVideo(page, "timecode.mp4");
  await page.keyboard.press("Space");
  // Nothing but the page becoming hidden writes this soon after the start: the
  // first regular write comes after 5 s (STORE-11).
  await expect.poll(() => videoTime(page)).toBeGreaterThan(1.5);

  await reopenAfterReload(page, dialog, videoFixture("timecode.mp4"));

  await expect.poll(() => videoTime(page)).toBeGreaterThan(1.4);
  expect(await videoTime(page)).toBeLessThan(4.5);
});

test("comes back near where it was after its page was closed while it played", async ({
  page,
  context,
}) => {
  await openVideo(page, "timecode.mp4");
  await page.keyboard.press("Space");
  // Before the first regular write, as in the test of a reload.
  await expect.poll(() => videoTime(page)).toBeGreaterThan(1.5);

  // Asked to run its handlers, the page is closed only after the call returns.
  const closed = page.waitForEvent("close");
  await page.close({ runBeforeUnload: true });
  await closed;
  const next = await context.newPage();
  await openVideo(next, "timecode.mp4");

  await expect.poll(() => videoTime(next)).toBeGreaterThan(1.4);
  expect(await videoTime(next)).toBeLessThan(4.5);
});

test("writes the position when the page becomes hidden while it plays", async ({
  page,
}) => {
  await openVideo(page, "timecode.mp4");
  await page.keyboard.press("Space");
  await expect.poll(() => videoTime(page)).toBeGreaterThan(1);
  expect(await storedIn(page, "video-states")).toEqual([]);

  // A test cannot hide a page and go on with it, so the page is only told that
  // it is hidden. It stays alive, unlike one that is left.
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });

  // Sooner than the first regular write, 5 s after the start.
  await expect
    .poll(() => storedIn(page, "video-states"), { timeout: 2000 })
    .toMatchObject([{ positionMs: expect.any(Number) }]);
  await expect(page.locator("video")).toHaveJSProperty("paused", false);
});
