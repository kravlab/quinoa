// Where the button of the app menu and the open menu are in the window of the
// desktop UI, and what they look like (UI-9, UI-11, ERR-8).
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import {
  appMenu,
  appMenuButton,
  appMenuItem,
} from "../shared/testing/app-menu.ts";
import { button, panelElement } from "../shared/testing/locators.ts";
import { boxOf, reachable, textContrasts } from "../shared/testing/looks.ts";
import { subtitlesButton } from "../shared/testing/subtitles-menu.ts";
import { renderDesktop, renderPlayer } from "./testing/render-desktop.ts";

/** The window sizes of the tests: a wide one, and a narrow and low one. */
const WINDOWS = [
  [900, 500],
  [320, 360],
] as const;

/** Demands that the open menu is within the window with every item in reach. */
function expectInReach(width: number): void {
  const { left, right, top } = boxOf(appMenu);
  expect(left).toBeGreaterThanOrEqual(0);
  expect(right).toBeLessThanOrEqual(width);
  expect(top).toBeGreaterThanOrEqual(0);
  const items = appMenu.getByRole("menuitem").elements();
  expect(items).toHaveLength(5);
  expect(items.map(reachable)).toEqual(items.map(() => true));
}

describe("the app menu of the empty video area", () => {
  it.each(WINDOWS)(
    "opens upward from its bottom right corner, in a window of %i by %i (UI-9)",
    async (width, height) => {
      await page.viewport(width, height);
      const { appInstaller } = await renderDesktop();
      appInstaller.offer();
      const button = boxOf(appMenuButton);
      expect(width - button.right).toBeLessThanOrEqual(16);
      expect(height - button.bottom).toBeLessThanOrEqual(16);

      await appMenuButton.click();

      await expect.element(appMenu).toBeVisible();
      expect(boxOf(appMenu).bottom).toBeLessThanOrEqual(button.top);
      expectInReach(width);
    },
  );

  it("is closed by Esc with no video open (PLAY-16)", async () => {
    const { app } = await renderDesktop();
    await appMenuButton.click();
    await expect.element(appMenu).toBeVisible();

    await userEvent.keyboard("{Escape}");

    await expect.element(appMenu).not.toBeInTheDocument();
    await expect.element(appMenuButton).toHaveFocus();
    expect(read(app.openPanel)).toBeNull();
  });

  it("does not stay open over a video that opens (UI-9)", async () => {
    const harness = await renderDesktop();
    await appMenuButton.click();
    await expect.element(appMenu).toBeVisible();

    await harness.open("a.mp4");

    await expect.poll(panelElement).toBeDefined();
    expect(appMenu.elements()).toEqual([]);
    expect(read(harness.app.openPanel)).toBeNull();
  });
});

describe("the app menu of the control panel", () => {
  it.each(WINDOWS)(
    "opens above the panel, over its button, in a window of %i by %i",
    async (width, height) => {
      await page.viewport(width, height);
      const { appInstaller } = await renderPlayer();
      appInstaller.offer();

      await appMenuButton.click();

      await expect.element(appMenu).toBeVisible();
      expect(boxOf(appMenu).bottom).toBeLessThanOrEqual(
        boxOf(panelElement()).top,
      );
      // The button is at the right end of its row, also where the panel has two.
      const button = boxOf(appMenuButton);
      expect(width - button.right).toBeLessThanOrEqual(16);
      expect(boxOf(appMenu).left).toBeLessThan(button.left);
      expect(boxOf(appMenu).right).toBeGreaterThanOrEqual(button.right);
      expectInReach(width);
    },
  );

  // One more row would leave a low window too little room above the panel.
  it("has its button in the row of Subtitles and Open, also with a wide font", async () => {
    await page.viewport(320, 360);
    await renderPlayer();
    // The widths of these texts in the bold DejaVu Sans, whatever font there is.
    const texts = [
      [subtitlesButton, 81.1],
      [button("Open"), 47.4],
    ] as const;
    for (const [locator, width] of texts) {
      const { style } = locator.element() as HTMLElement;
      style.boxSizing = "content-box";
      style.width = `${width}px`;
    }

    const { top } = boxOf(appMenuButton);

    expect(top).toBeLessThan(boxOf(subtitlesButton).bottom);
    expect(top).toBeLessThan(boxOf(button("Open")).bottom);
  });

  it("stays below a Notice, which stays in reach (ERR-8)", async () => {
    // Room for more than the 8rem that the menu keeps, and less than it is high.
    await page.viewport(900, 370);
    const harness = await renderPlayer();
    harness.appInstaller.offer();
    harness.app.reportUnexpectedError(new Error("bug"));
    const notice = page.getByRole("alert");
    await expect.element(notice).toBeVisible();

    await appMenuButton.click();

    await expect.element(appMenu).toBeVisible();
    await expect
      .poll(() => boxOf(appMenu).top)
      .toBeGreaterThanOrEqual(boxOf(notice).bottom);
    expect(reachable(appMenuItem("About").element())).toBe(true);
  });
});

describe("the look of the app menu", () => {
  it("has items that can be read (UI-11)", async () => {
    const { appInstaller } = await renderPlayer();
    appInstaller.offer();

    await appMenuButton.click();

    await expect.element(appMenuItem("Install")).toBeVisible();
    const contrasts = textContrasts(appMenu.element());
    expect(Object.keys(contrasts)).toHaveLength(5);
    for (const [text, ratio] of Object.entries(contrasts)) {
      expect(ratio, text).toBeGreaterThanOrEqual(4.5);
    }
  });
});
