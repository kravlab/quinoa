// When the control panel goes away during real playback, and what the browser's
// own pointer and focus handling make of it (PLAY-10).
import type { Page } from "@playwright/test";

import { playPause, slowDown } from "./fixtures/controls.ts";
import { onPhone } from "./fixtures/device.ts";
import { openVideo, slider } from "./fixtures/player.ts";
import { pressAt } from "./fixtures/pointer.ts";
import { expect, test } from "./fixtures/test.ts";

/** Opens the 5 s video and plays it at half speed, so that it lasts 10 s. */
async function playSlowly(page: Page) {
  await openVideo(page, "timecode.mp4");
  await slowDown(page);
  await playPause(page);
  await expect(page.locator("video")).toHaveJSProperty("paused", false);
}

/** The middle of an element, on the page. */
async function middleOf(element: ReturnType<Page["locator"]>) {
  const box = await element.boundingBox();
  if (!box) throw new Error("The element is not on the page.");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// The headless browser of the tests sends no pointer move of its own when the
// panel goes away under a resting mouse, only the events of a new element under
// it. So these show what the user sees, and the component tests show that such
// a move is no input.
for (const [where, target] of [
  ["where the panel was", (page: Page) => slider(page)],
  ["over the picture", (page: Page) => page.getByTestId("video-area")],
] as const) {
  test(`hides the panel and keeps it away from a pointer resting ${where}`, async ({
    page,
  }) => {
    test.skip(onPhone(), "No pointer rests over a phone.");
    await playSlowly(page);
    const at = await middleOf(target(page));
    await page.mouse.move(at.x, at.y);

    await expect(slider(page)).toHaveCount(0);

    // Bounded: a panel that bounced back would still be there.
    await page.waitForTimeout(1_000);
    // Without retries, which would wait for the panel to go a second time.
    expect(await slider(page).count()).toBe(0);
    await expect(page.locator("video")).toHaveJSProperty("paused", false);

    await page.mouse.move(at.x + 20, at.y);
    await expect(slider(page)).toBeVisible();
  });
}

test("keeps the panel while the time slider is dragged, however long", async ({
  page,
}) => {
  await playSlowly(page);
  const box = await slider(page).boundingBox();
  if (!box) throw new Error("The time slider is not on the page.");
  const y = box.y + box.height / 2;
  const press = await pressAt(page, { x: box.x + box.width * 0.2, y });
  // Near the start, so that the video does not end while the test waits.
  await press.moveTo({ x: box.x + box.width * 0.05, y });

  // Bounded: longer than the time after which an untouched panel goes.
  await page.waitForTimeout(4_000);

  // A paused or ended video would keep the panel by itself.
  await expect(page.locator("video")).toHaveJSProperty("paused", false);
  expect(await slider(page).count()).toBe(1);

  await press.lift();
  await expect(slider(page)).toHaveCount(0);
  await expect(page.locator("video")).toHaveJSProperty("paused", false);
});

test("brings the panel back on Tab, with the focus in it", async ({ page }) => {
  test.skip(onPhone(), "On a phone only a tap brings it back (PLAY-10).");
  await playSlowly(page);
  await expect(slider(page)).toHaveCount(0);

  await page.keyboard.press("Tab");

  // The first control of the panel, which the browser finds only if the panel
  // is there before it moves the focus.
  await expect(page.getByRole("button", { name: "Pause" })).toBeFocused();
  await expect(page.locator("video")).toHaveJSProperty("paused", false);
});

test("has the panel there when the video ends", async ({ page }) => {
  await openVideo(page, "timecode.mp4");
  await playPause(page);
  await expect(slider(page)).toHaveCount(0);

  await expect(page.locator("video")).toHaveJSProperty("ended", true);

  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:05 of 0:05");
});
