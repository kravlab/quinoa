// The room that the dictionary settings of the mobile UI take, and leave to the
// Notices over them (UI-9, UI-11, ERR-8).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { dictionaryNamed } from "../../core/testing/picked-dictionaries.ts";
import { damagedAtStart } from "../shared/testing/damaged-dictionaries.ts";
import {
  openSettings,
  openWithDictionaries,
  rowButton,
  rowNames,
  settings,
} from "../shared/testing/dictionary-settings.ts";
import { reachable } from "../shared/testing/looks.ts";
import {
  backButtonOf,
  hitAcrossScreen,
  hitIn,
  showErrors,
} from "./testing/full-screen-view.ts";
import { renderMobile, renderPlayer } from "./testing/render-mobile.ts";
import {
  beyondTheSides,
  controls,
  SCREENS,
  tooSmall,
} from "./testing/targets.ts";

/** The Back button of the settings. */
const backButton = backButtonOf(settings);

describe("the dictionary settings", () => {
  it.each(SCREENS)(
    "fill a screen of %i by %i px, over the control panel too (UI-9)",
    async (width, height) => {
      await page.viewport(width, height);
      const harness = await renderPlayer();

      await openSettings(harness);

      const box = settings.element().getBoundingClientRect();
      expect([box.left, box.top, box.width, box.height]).toEqual([
        0,
        0,
        width,
        height,
      ]);
      expect(hitAcrossScreen(settings.element())).not.toContain(false);
    },
  );

  it("scroll under their title, and never the page (UI-9)", async () => {
    await page.viewport(844, 390);
    const harness = await renderPlayer();
    await openWithDictionaries(harness, "One", "Two", "Three", "Four", "Five");

    const all = controls(settings.element());
    // Back, Add dictionaries and the four of each row.
    expect(all).toHaveLength(22);
    expect(all.filter((each) => !reachable(each))).toEqual([]);

    // The last one is in sight now, and so is Back, without a scroll to it.
    const { x, y } = backButton.element().getBoundingClientRect();
    const hit = document.elementFromPoint(x + 24, y + 24);
    expect(backButton.element().contains(hit)).toBe(true);
    const scrolled = [...document.querySelectorAll("*")].filter(
      (each) => each.scrollTop > 0,
    );
    expect(
      scrolled.map((each) => getComputedStyle(each).overscrollBehaviorY),
    ).toEqual(["contain"]);
  });
});

describe("the controls of the dictionary settings", () => {
  it("have 48 by 48 px and stay on every screen, with long names (UI-11)", async () => {
    const long = "a".repeat(150);
    const harness = await renderMobile(await damagedAtStart("Damaged", long));
    await openSettings(harness);
    harness.dictionaryStore.holdImports(0.5);
    await harness.importDictionaries(
      ...dictionaryNamed(`importing ${long}`, ""),
      // Without its `.ifo`, so its import fails.
      ...dictionaryNamed(`failed ${long}`, "").slice(1),
    );
    await expect.poll(() => rowNames().length).toBe(4);
    await rowButton(long, "Remove").click();
    await expect.element(rowButton(long, "Confirm remove")).toBeVisible();
    // Back and Add dictionaries; two arrows and two more of each stored one;
    // Cancel; two of the failed one.
    expect(controls(settings.element())).toHaveLength(13);

    for (const [width, height] of SCREENS) {
      await page.viewport(width, height);

      expect(tooSmall(), `${width} px`).toEqual([]);
      expect(beyondTheSides(), `${width} px`).toEqual([]);
      const wide = [...settings.element().querySelectorAll("*")].filter(
        (each) => each.scrollWidth > each.clientWidth && each.clientWidth > 0,
      );
      expect(wide, `${width} px`).toEqual([]);
    }
  });
});

describe.each([
  [360, 740],
  [844, 390],
])("on a screen of %i by %i px", (width, height) => {
  it.each([1, 3])(
    "the dictionary settings lie below %i Notices, with all in reach (ERR-8)",
    async (count) => {
      await page.viewport(width, height);
      const harness = await renderPlayer();
      await openWithDictionaries(harness, "One", "Two");

      await showErrors(harness, count);

      const back = backButton.element();
      expect(back.contains(hitIn(back))).toBe(true);
      const notices = page.getByRole("alert").elements();
      expect(notices).toHaveLength(count);
      const ofNotices = notices.flatMap((each) => controls(each));
      expect(ofNotices.filter((each) => !reachable(each))).toEqual([]);
      const ofSettings = controls(settings.element());
      expect(ofSettings.filter((each) => !reachable(each))).toEqual([]);
    },
  );
});
