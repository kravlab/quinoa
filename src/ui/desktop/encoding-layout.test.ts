// The room the Encoding list takes in the Subtitles menu, and its contrast
// (PLAY-27, UI-11).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { srtFile } from "../../core/testing/srt-file.ts";
import { encodingButton, encodingList } from "./testing/encoding.ts";
import { openList } from "./testing/encoding-menu.ts";
import { panelElement } from "./testing/locators.ts";
import { reachable, textContrasts } from "./testing/looks.ts";
import { renderPlayer } from "./testing/render-desktop.ts";
import { subtitlesButton, subtitlesMenu } from "./testing/subtitles-menu.ts";

/** The desktop UI with the menu open and both tracks loaded. */
async function renderBoth(name: string) {
  const harness = await renderPlayer();
  await harness.pickFile(1, srtFile(name));
  await harness.pickFile(2, srtFile(name));
  await subtitlesButton.click();
  await expect.element(encodingButton(2)).toBeInTheDocument();
  return harness;
}

describe("the open Encoding list", () => {
  it.each([
    ["a wide", 900, 700, 1],
    ["a narrow and low", 320, 360, 1],
    ["a narrow and low", 320, 360, 2],
  ] as const)(
    "stays within %s window of %i by %i, for Track %i, with all of the menu reachable",
    async (_window, width, height, track) => {
      await page.viewport(width, height);
      // A name that is one long word.
      await renderBoth(`${"a".repeat(150)}.srt`);
      const menu = subtitlesMenu.element();
      const before = menu.getBoundingClientRect().width;

      await openList(track);

      const list = encodingList(track).element();
      const box = menu.getBoundingClientRect();
      expect(box.width).toBe(before);
      expect(box.right).toBeLessThanOrEqual(width);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(
        panelElement().getBoundingClientRect().top,
      );
      expect(menu.scrollWidth).toBe(menu.clientWidth);
      // It scrolls inside, and does not push the rest of the menu far away.
      expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
      expect(list.scrollWidth).toBe(list.clientWidth);
      expect(list.getBoundingClientRect().height).toBeLessThanOrEqual(
        height * 0.4,
      );
      const controls = [...menu.querySelectorAll("button")];
      // Auto and the 38 encodings of SUB-39 besides the buttons of the two rows.
      expect(controls).toHaveLength(22 + 39);
      expect(controls.filter((each) => !reachable(each))).toEqual([]);
    },
  );
});

describe("the Encoding list", () => {
  it.each(["automatic", "manual"])(
    "keeps its texts readable with an %s choice",
    async (choice) => {
      const harness = await renderBoth("a.srt");
      if (choice === "manual") {
        harness.app.commands.run({
          id: "sub.set-encoding",
          args: { track: 1, encoding: "windows-1252" },
        });
      }

      await openList(1);

      const contrasts = textContrasts(subtitlesMenu.element());
      expect(Object.keys(contrasts)).toEqual(
        expect.arrayContaining([
          choice === "manual" ? "Auto" : "Auto (UTF-8)",
          "Unicode",
          "UTF-8",
          "windows-1252",
        ]),
      );
      for (const [text, ratio] of Object.entries(contrasts)) {
        expect(ratio, text).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
});
