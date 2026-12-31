// What the Audio menu of the desktop UI looks like, and its place in the window.
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { audioTrack } from "../../core/testing/audio-tracks.ts";
import {
  audioButton,
  audioMenu,
  audioRows,
  FOUR_AUDIO_TRACKS,
} from "../shared/testing/audio-menu.ts";
import { boxOf, reachable, textContrasts } from "../shared/testing/looks.ts";
import { renderPlayerWithAudio } from "./testing/render-desktop.ts";

/** The style of a row as the browser applies it; the first has number 1. */
const styleOf = (number: number) =>
  getComputedStyle(audioRows.nth(number - 1).element());

describe("the looks of the Audio menu", () => {
  it("mark a row that cannot be chosen, with every text readable", async () => {
    await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);
    await audioButton.click();
    await expect.element(audioRows.nth(3)).toBeVisible();

    expect(styleOf(3).cursor).toBe("default");
    expect(styleOf(2).cursor).toBe("pointer");
    expect(styleOf(3).color).not.toBe(styleOf(2).color);
    const ground = styleOf(3).backgroundColor;
    await audioRows.nth(2).hover({ force: true });
    expect(styleOf(3).backgroundColor).toBe(ground);

    const contrasts = audioRows
      .elements()
      .flatMap((row) => Object.values(textContrasts(row)));
    // Two texts in each row.
    expect(contrasts).toHaveLength(8);
    expect(Math.min(...contrasts)).toBeGreaterThanOrEqual(4.5);
  });

  it("put the details in small text below the name, both at the left", async () => {
    await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);
    await audioButton.click();
    await expect.element(audioMenu).toBeVisible();

    for (const row of audioRows.elements()) {
      const [name, details] = [...row.children];
      expect(boxOf(details!).top).toBeGreaterThanOrEqual(boxOf(name!).bottom);
      expect(boxOf(details!).height).toBeLessThan(boxOf(name!).height);
      expect(getComputedStyle(row).textAlign).toMatch(/^(start|left)$/);
    }
  });
});

describe("the open Audio menu with long names", () => {
  /** More than a low window has room for, with names of words and of one word. */
  const LONG = Array.from({ length: 12 }, (_, index) =>
    audioTrack(index + 1, {
      language: "en",
      name: (index % 2 ? "word " : "a").repeat(40).trim(),
    }),
  );

  it.each([
    [1280, 720],
    [844, 390],
    [320, 700],
    [320, 360],
  ])(
    "stays in a window of %i by %i px, above its button, with every row in reach",
    async (width, height) => {
      await page.viewport(width, height);
      await renderPlayerWithAudio(LONG);
      await audioButton.click();
      const menu = audioMenu.element();
      const box = boxOf(menu);

      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(boxOf(audioButton).top);
      expect(menu.scrollWidth).toBe(menu.clientWidth);
      expect(document.documentElement.scrollWidth).toBe(width);
      const rows = audioRows.elements();
      expect(rows).toHaveLength(12);
      expect(rows.filter((row) => !reachable(row))).toEqual([]);
    },
  );

  it("wraps them instead of taking a wide window", async () => {
    await page.viewport(1280, 720);
    await renderPlayerWithAudio(LONG);
    await audioButton.click();

    // 22rem, as the Subtitles menu.
    expect(boxOf(audioMenu).width).toBeLessThanOrEqual(352);
  });
});
