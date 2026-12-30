// The room the rows of the dictionary settings take, and their contrast (UI-9,
// UI-11).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { dictionaryNamed } from "../../core/testing/picked-dictionaries.ts";
import {
  openSettings,
  rowButton,
  settings,
} from "../shared/testing/dictionary-settings.ts";
import { reachable, textContrasts } from "../shared/testing/looks.ts";
import { renderPlayer } from "./testing/render-desktop.ts";
import {
  renderDamagedAtStart,
  renderFoundDamaged,
  renderDictionaries,
} from "./testing/render-dictionaries.ts";

/** The files of a dictionary whose import fails, as its `.ifo` is missing. */
const incomplete = (base: string) => dictionaryNamed(base, "").slice(1);

describe("the rows of the dictionary settings", () => {
  it("scroll under the title, with every button reachable", async () => {
    await page.viewport(800, 450);
    const harness = await renderPlayer();
    await openSettings(harness);
    const panel = settings.element();
    const { bottom } = panel.getBoundingClientRect();
    const close = settings.getByRole("button", { name: "Close" }).element();

    for (const base of ["a", "b", "c", "d", "e", "f"]) {
      await harness.importDictionaries(...incomplete(base));
    }

    await expect.poll(() => panel.querySelectorAll("li").length).toBe(6);
    expect(panel.getBoundingClientRect().bottom).toBe(bottom);
    const buttons = [...panel.querySelectorAll("li button")];
    // "Pick files again" and "Dismiss" of each.
    expect(buttons).toHaveLength(12);
    expect(buttons.filter((each) => !reachable(each))).toEqual([]);
    // Both are in sight at once: nothing had to scroll back to the title.
    expect(reachable(close)).toBe(true);
    const last = buttons.at(-1)!.getBoundingClientRect();
    expect(last.bottom).toBeLessThanOrEqual(bottom);
  });

  it("break a name that is one long word instead of growing with it", async () => {
    await page.viewport(320, 450);
    const harness = await renderPlayer();
    await openSettings(harness);
    const panel = settings.element();
    const { width } = panel.getBoundingClientRect();

    await harness.importDictionaries(
      ...dictionaryNamed("a", "a".repeat(150)),
      ...incomplete("b".repeat(150)),
    );

    await expect.poll(() => panel.querySelectorAll("li").length).toBe(2);
    expect(panel.getBoundingClientRect().width).toBe(width);
    for (const row of panel.querySelectorAll("li")) {
      expect(row.getBoundingClientRect().right).toBeLessThan(width);
      expect(row.scrollWidth).toBe(row.clientWidth);
    }
  });

  it.each([320, 800])(
    "keep Confirm remove in the place of Remove in a window of %i px",
    async (width) => {
      await renderDictionaries("a");
      await page.viewport(width, 450);
      /** Where this button of the row is on the page. */
      const boxOf = (name: string) =>
        rowButton("a", name).element().getBoundingClientRect().toJSON();
      const before = boxOf("Remove");

      await rowButton("a", "Remove").click();
      await expect.element(rowButton("a", "Confirm remove")).toBeVisible();

      expect(boxOf("Confirm remove")).toEqual(before);
    },
  );

  it.each([
    { found: "by a lookup", render: renderFoundDamaged },
    { found: "at the start", render: renderDamagedAtStart },
  ])(
    "hold their controls in a narrow window, one found damaged $found",
    async ({ render }) => {
      await render("a", "b", "c".repeat(150));
      await page.viewport(320, 450);
      const panel = settings.element();
      await expect.poll(() => panel.querySelectorAll("li").length).toBe(3);

      const buttons = [...panel.querySelectorAll("li button")];
      const outside = buttons.filter((button) => {
        const row = button.closest("li")!.getBoundingClientRect();
        return button.getBoundingClientRect().right > row.right;
      });
      expect(outside).toEqual([]);
      expect(buttons.filter((each) => !reachable(each))).toEqual([]);
      const lists = [...panel.querySelectorAll("li, li div")];
      expect(
        lists.filter((each) => each.scrollWidth > each.clientWidth),
      ).toEqual([]);
    },
  );

  it("keep their texts readable in every state (UI-11)", async () => {
    const harness = await renderPlayer();
    await openSettings(harness);
    await harness.importDictionaries(...dictionaryNamed("a", "Imported"));
    await rowButton("Imported", "Remove").click();
    harness.dictionaryStore.holdImports(0.5);
    await harness.importDictionaries(
      ...dictionaryNamed("importing", ""),
      ...incomplete("failed"),
    );
    const panel = settings.element();
    await expect.poll(() => panel.querySelectorAll("li").length).toBe(3);

    const contrasts = textContrasts(panel);

    expect(Object.keys(contrasts)).toEqual([
      "Dictionaries",
      "Add dictionaries",
      "Imported",
      "Enabled",
      "Confirm remove",
      "importing",
      "Cancel",
      "failed",
      "Import failed: some of the files are missing",
      "Pick files again",
      "Dismiss",
    ]);
    for (const [text, ratio] of Object.entries(contrasts)) {
      expect(ratio, text).toBeGreaterThanOrEqual(4.5);
    }
  });
});
