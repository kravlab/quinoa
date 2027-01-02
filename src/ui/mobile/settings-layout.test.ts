// The room that Settings and About of the mobile UI take, and leave to the Notices
// over them, and what a finger presses in them (UI-9, UI-11, ERR-8).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { reachable } from "../shared/testing/looks.ts";
import { aboutPanel, settingsPanel } from "../shared/testing/settings.ts";
import { backButtonOf, hitIn, showErrors } from "./testing/full-screen-view.ts";
import { renderPlayer } from "./testing/render-mobile.ts";
import { controls } from "./testing/targets.ts";

/** Each view with the command that opens it and how many controls it has. */
const VIEWS = [
  ["Settings", settingsPanel, "app.open-settings", 5],
  ["About", aboutPanel, "app.open-about", 10],
] as const;

describe.each(VIEWS)("%s", (_name, view, id, count) => {
  it.each([
    [360, 740],
    [844, 390],
  ])(
    "lies below three Notices on a screen of %i by %i px, with all in reach (ERR-8)",
    async (width, height) => {
      await page.viewport(width, height);
      const harness = await renderPlayer();
      harness.app.commands.run({ id });
      await expect.element(view).toBeVisible();

      await showErrors(harness, 3);

      const back = backButtonOf(view).element();
      expect(back.contains(hitIn(back))).toBe(true);
      const ofNotices = page
        .getByRole("alert")
        .elements()
        .flatMap((each) => controls(each));
      expect(ofNotices.filter((each) => !reachable(each))).toEqual([]);
      const ofView = controls(view.element());
      expect(ofView).toHaveLength(count);
      expect(ofView.filter((each) => !reachable(each))).toEqual([]);
    },
  );
});
