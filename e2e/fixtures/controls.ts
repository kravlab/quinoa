// What the user does with the open player, however the device takes it: a key on a
// desktop, a tap on a button on a phone, which has no keys (UI-6, PLAY-9).
import type { Page } from "@playwright/test";

import { onPhone } from "./device.ts";
import { openMenu, rowButton } from "./subtitles-menu.ts";
import { expect } from "./test.ts";

/** Presses `key` on a desktop, or taps the button of this name on a phone. */
const act = (key: string, button: string | RegExp) => (page: Page) =>
  onPhone()
    ? page.getByRole("button", { name: button, exact: true }).tap()
    : page.keyboard.press(key);

export const playPause = act("Space", /^(Play|Pause)$/);
export const seekBack = act("Control+ArrowLeft", "Seek back 5 s");
export const seekForward = act("Control+ArrowRight", "Seek forward 5 s");
export const previousCue = act("ArrowLeft", "Previous cue");
export const nextCue = act("ArrowRight", "Next cue");
export const toggleFullscreen = act("KeyF", /^(Enter|Leave) fullscreen$/);

/**
 * Closes what is open on top: Esc on a desktop, the system Back action on a phone
 * (UI-12). Playwright has no Back, but Chrome makes the same close request of an
 * Esc that no key handler takes, which reaches the CloseWatcher of the app.
 */
export const dismiss = (page: Page) => page.keyboard.press("Escape");

/** Presses a button of a track in the Subtitles menu, which is closed again. */
async function pressInMenu(page: Page, track: 1 | 2, name: string) {
  await openMenu(page);
  await rowButton(page, track, name).tap();
  await dismiss(page);
  await expect(page.getByRole("dialog", { name: "Subtitles" })).toHaveCount(0);
}

/** Hides a track, or shows it again. The Subtitles menu is closed. */
export const toggleTrack = (page: Page, track: 1 | 2) =>
  onPhone()
    ? pressInMenu(page, track, "Show")
    : page.keyboard.press(`Digit${track}`);

/**
 * Moves the Cues of a track by 0.1 s, one step of its Subtitle offset. The
 * Subtitles menu is closed.
 */
export function stepSubtitleOffset(
  page: Page,
  track: 1 | 2,
  way: "earlier" | "later",
): Promise<void> {
  if (onPhone()) {
    const verb = way === "earlier" ? "Decrease" : "Increase";
    return pressInMenu(page, track, `${verb} subtitle offset`);
  }
  const key = way === "earlier" ? "KeyZ" : "KeyX";
  return page.keyboard.press(track === 1 ? key : `Shift+${key}`);
}

/** Chooses a speed in the Speed menu. */
export async function chooseSpeed(page: Page, speed: string) {
  await page.getByRole("button", { name: /^Speed:/ }).click();
  await page.getByRole("menuitemradio", { name: speed, exact: true }).click();
}

/**
 * Shows the control panel, which goes away 3 s after the last input while the
 * video plays (PLAY-10).
 */
export async function showPanel(page: Page) {
  if (onPhone()) return page.locator("video").tap();
  // Two places, so that the mouse has moved wherever it was.
  await page.mouse.move(10, 10);
  await page.mouse.move(20, 10);
}

/** Opens the Audio menu with its button of the control panel. */
export const openAudioMenu = (page: Page) =>
  page.getByRole("button", { name: "Audio", exact: true }).click();

/** The row of the open Audio menu whose first line is `name`. */
export const audioRow = (page: Page, name: string) =>
  page
    .getByRole("menu", { name: "Audio", exact: true })
    .getByRole("menuitemradio")
    .filter({ has: page.getByText(name, { exact: true }) });

/** Chooses the Audio track of this name in the Audio menu. */
export async function chooseAudioTrack(page: Page, name: string) {
  await openAudioMenu(page);
  await audioRow(page, name).click();
}

/** Halves the speed of the video, which has the normal one. */
export async function slowDown(page: Page) {
  if (onPhone()) return chooseSpeed(page, "0.5×");
  await page.keyboard.press("BracketLeft");
  await page.keyboard.press("BracketLeft");
}
