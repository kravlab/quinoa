// How the desktop UI shares the window: the panel lies over the video, and what
// tells the user something stays clear of the panel (PLAY-10, ERR-4, ERR-8).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { srtFile } from "../../core/testing/srt-file.ts";
import { panelElement } from "./testing/locators.ts";
import { renderPlayer } from "./testing/render-desktop.ts";
import {
  rowButton,
  subtitlesButton,
  subtitlesMenu,
} from "./testing/subtitles-menu.ts";

/** What the pointer would hit at points all over the panel that are not in it. */
function coveringThePanel(): (Element | null)[] {
  const panel = panelElement();
  const { left, right, top, bottom } = panel.getBoundingClientRect();
  return [left + 1, (left + right) / 2, right - 1]
    .flatMap((x) =>
      [top + 1, (top + bottom) / 2, bottom - 1].map((y) =>
        document.elementFromPoint(x, y),
      ),
    )
    .filter((hit) => !panel.contains(hit));
}

describe("the video area", () => {
  it("fills the whole window, under the panel too", async () => {
    await page.viewport(900, 500);
    await renderPlayer();

    const area = page.getByTestId("video-area").element();

    expect(area.getBoundingClientRect()).toMatchObject({
      x: 0,
      y: 0,
      width: 900,
      height: 500,
    });
    expect(coveringThePanel()).toEqual([]);
  });
});

/** Whether the pointer would hit `element` where it is, once scrolled to. */
function reachable(element: Element): boolean {
  element.scrollIntoView({ block: "nearest" });
  const { x, y, width, height } = element.getBoundingClientRect();
  return element.contains(
    document.elementFromPoint(x + width / 2, y + height / 2),
  );
}

describe("the Subtitles menu", () => {
  it.each([
    ["a wide", 900, 700],
    ["a narrow and low", 320, 360],
  ])(
    "lies above the panel, within %s window, with every control reachable",
    async (_window, width, height) => {
      await page.viewport(width, height);
      const harness = await renderPlayer();
      await subtitlesButton.click();
      const menu = subtitlesMenu.element();
      const narrow = menu.getBoundingClientRect().width;
      // A name that is one long word, in both rows.
      const name = `${"a".repeat(150)}.srt`;
      await harness.pickFile(1, srtFile(name));
      await harness.pickFile(2, srtFile(name));
      await expect.element(rowButton(2, "Unload")).toBeInTheDocument();

      const box = menu.getBoundingClientRect();
      expect(box.width).toBe(narrow);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
      // At the right end of the panel.
      expect(width - box.right).toBeLessThanOrEqual(8);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(
        panelElement().getBoundingClientRect().top,
      );
      const buttons = subtitlesMenu.getByRole("button").elements();
      expect(buttons).toHaveLength(12);
      expect(buttons.map(reachable)).toEqual(buttons.map(() => true));
      expect(menu.scrollWidth).toBe(menu.clientWidth);
    },
  );
});

describe("the Notices", () => {
  it("are never covered by the panel, also when the window has no room for all", async () => {
    await page.viewport(320, 360);
    const harness = await renderPlayer();
    for (const name of ["1.txt", "2.txt", "3.txt"]) {
      await harness.open("a.mp4", name);
    }
    await expect.element(page.getByRole("status").first()).toBeVisible();
    const closes = page.getByRole("button", { name: "Close" }).elements();

    expect(closes.map(reachable)).toEqual([true, true, true]);
    expect(coveringThePanel()).toEqual([]);
  });

  it.each([
    ["a wide", 900, 500],
    ["a narrow and low", 320, 360],
  ])(
    "and the inline failure both stay above the panel in %s window",
    async (_window, width, height) => {
      await page.viewport(width, height);
      const harness = await renderPlayer();
      for (const name of ["1.txt", "2.txt"]) {
        await harness.open("a.mp4", name);
      }
      harness.engine.fail(new Error("decode"));
      const retry = page.getByRole("button", { name: "Retry" });
      await expect.element(retry).toBeVisible();
      const buttons = [
        retry.element(),
        page.getByRole("button", { name: "Open file" }).element(),
        ...page.getByRole("button", { name: "Close" }).elements(),
      ];

      expect(buttons.map(reachable)).toEqual([true, true, true, true]);
      expect(coveringThePanel()).toEqual([]);
      const notices = page.getByRole("status").elements();
      const card = page.getByRole("alert").element().getBoundingClientRect();
      for (const notice of notices) {
        const box = notice.getBoundingClientRect();
        expect(box.bottom).toBeLessThanOrEqual(card.top);
      }
    },
  );

  it("leave the pointer to the picture beside them", async () => {
    await page.viewport(900, 500);
    const harness = await renderPlayer();
    await harness.open("a.mp4", "1.txt");
    await expect.element(page.getByRole("status")).toBeVisible();

    const area = page.getByTestId("video-area").element();

    expect(area.contains(document.elementFromPoint(10, 10))).toBe(true);
  });
});
