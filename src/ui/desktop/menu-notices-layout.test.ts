// The room the open Subtitles menu leaves to the stack of Notices (ERR-8,
// PLAY-27).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { read } from "../../core/observable.ts";
import type { AppHarness } from "../../core/testing/app-harness.ts";
import { FakePickedFile } from "../../core/testing/fake-picked-file.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { panelElement } from "./testing/locators.ts";
import { reachable } from "./testing/looks.ts";
import { renderPlayer } from "./testing/render-desktop.ts";
import {
  subtitlesButton,
  subtitlesMenu,
  trackRow,
} from "./testing/subtitles-menu.ts";

/** The desktop UI with both tracks loaded and the menu open. */
async function renderBoth() {
  const harness = await renderPlayer();
  await harness.pickFile(1, srtFile("one.srt"));
  await harness.pickFile(2, srtFile("two.srt"));
  await subtitlesButton.click();
  await expect.element(subtitlesMenu).toBeVisible();
  return harness;
}

/** Shows an error Notice, which stays until closed, for a file of this name. */
async function showError(harness: AppHarness, name: string): Promise<void> {
  await harness.pickFile(1, new FakePickedFile(name));
  await expect
    .element(page.getByRole("alert").filter({ hasText: name }))
    .toBeVisible();
}

/** Shows a stack of Notices too high to leave a low window any room. */
async function showErrors(harness: AppHarness): Promise<void> {
  for (const name of ["1.txt", "2.txt", "3.txt"]) {
    await showError(harness, name);
  }
}

/** 8rem, or the height the window has above the panel where that is less. */
const leastHeight = () =>
  Math.min(128, panelElement().getBoundingClientRect().top - 8);

/** Where the open menu lies. */
const menuBox = () => subtitlesMenu.element().getBoundingClientRect();

/** The buttons of the open menu that the pointer cannot get to. */
const outOfReach = () =>
  [...subtitlesMenu.element().querySelectorAll("button")].filter(
    (button) => !reachable(button),
  );

describe("the open Subtitles menu while a Notice is shown", () => {
  it("stays below it, and gets its height back once it is closed", async () => {
    await page.viewport(1280, 720);
    const harness = await renderBoth();
    const { height } = menuBox();

    await showError(harness, "notes.txt");

    const alert = page.getByRole("alert");
    const { bottom } = alert.element().getBoundingClientRect();
    await expect.poll(() => menuBox().top).toBeGreaterThanOrEqual(bottom);
    const close = alert.getByRole("button", { name: "Close" });
    expect(reachable(close.element())).toBe(true);
    expect(outOfReach()).toEqual([]);

    // A click on Close would close the menu with it; a timer of the Notice does
    // not.
    for (const { id } of read(harness.app.notices.visible)) {
      harness.app.notices.close(id);
    }

    await expect.element(alert).not.toBeInTheDocument();
    await expect.poll(() => menuBox().height).toBe(height);
  });

  it.each([
    [320, 360],
    [320, 260],
  ])(
    "keeps 8rem, or what a window of %i by %i has above the panel",
    async (width, height) => {
      await page.viewport(width, height);
      const harness = await renderBoth();

      await showErrors(harness);

      await expect.poll(() => menuBox().height).toBe(leastHeight());
      expect(outOfReach()).toEqual([]);
    },
  );

  it.each([
    ["Encoding", /^Encoding: /],
    ["frame rate", /^Source frame rate: /],
  ])(
    "has every item of its open %s list within reach in a low window",
    async (_list, name) => {
      await page.viewport(320, 360);
      const harness = await renderBoth();
      await showErrors(harness);

      await trackRow(2).getByRole("button", { name }).click();

      await expect.element(trackRow(2).getByRole("menu")).toBeVisible();
      await expect.poll(() => menuBox().height).toBe(leastHeight());
      expect(outOfReach()).toEqual([]);
    },
  );
});
