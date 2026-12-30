// The room the marks take in the Subtitles menu, and their contrast (ERR-4,
// PLAY-27, UI-11).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { reachable, textContrasts } from "../shared/testing/looks.ts";
import {
  subtitlesButton,
  subtitlesMenu,
} from "../shared/testing/subtitles-menu.ts";
import { loadBroken, marks } from "../shared/testing/track-marks.ts";
import { renderPlayer } from "./testing/render-desktop.ts";

describe("the marks of both tracks", () => {
  it("stay within a narrow and low window, with every button reachable", async () => {
    await page.viewport(320, 360);
    const harness = await renderPlayer();
    await subtitlesButton.click();
    const menu = subtitlesMenu.element();
    const narrow = menu.getBoundingClientRect().width;
    // A name that is one long word.
    await loadBroken(harness, 1, "sub.unparsable", "a".repeat(150));
    await loadBroken(harness, 2, "sub.unparsable", "b".repeat(150));
    await expect.element(marks(2)).toBeInTheDocument();

    const box = menu.getBoundingClientRect();
    expect(box.width).toBe(narrow);
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(320);
    expect(menu.scrollWidth).toBe(menu.clientWidth);
    const buttons = [...menu.querySelectorAll("li button")];
    // "Change encoding" and "Unload" of each track.
    expect(buttons).toHaveLength(4);
    expect(buttons.filter((each) => !reachable(each))).toEqual([]);
  });

  it.each(["sub.unparsable", "sub.partly-skipped"] as const)(
    "keep their texts readable, as with %s",
    async (code) => {
      const harness = await renderPlayer();
      await loadBroken(harness, 1, code);
      await subtitlesButton.click();
      await expect.element(marks(1)).toBeVisible();

      const contrasts = textContrasts(marks(1).element());

      // The sentence and at least the one action.
      expect(Object.keys(contrasts).length).toBeGreaterThanOrEqual(2);
      for (const [text, ratio] of Object.entries(contrasts)) {
        expect(ratio, text).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
});
