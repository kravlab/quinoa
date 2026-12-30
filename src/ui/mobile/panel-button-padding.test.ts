// The room beside the text of the buttons of the mobile UI: the control panel
// gives its own buttons less of it, so that they fit in two rows.
import { describe, expect, it } from "vitest";
import type { Locator } from "vitest/browser";

import { button } from "../shared/testing/locators.ts";
import {
  rowButton,
  subtitlesButton,
} from "../shared/testing/subtitles-menu.ts";
import {
  renderPlayer,
  renderPlayerWithTracks,
} from "./testing/render-mobile.ts";

/** The padding left and right of each element, as the browser applies it. */
const inlinePaddings = (...locators: Locator[]) =>
  locators.map((each) => getComputedStyle(each.element()).paddingInline);

describe("the padding beside the text of a button", () => {
  it("is 10 px in the control panel", async () => {
    await renderPlayer();
    await expect.element(button("Open")).toBeVisible();

    expect(inlinePaddings(subtitlesButton, button("Open"))).toEqual([
      "10px",
      "10px",
    ]);
  });

  it("stays 14 px in the open Subtitles menu", async () => {
    await renderPlayerWithTracks();
    await subtitlesButton.click();
    await expect.element(rowButton(1, "Unload")).toBeVisible();

    expect(
      inlinePaddings(rowButton(1, "Pick file"), rowButton(1, "Unload")),
    ).toEqual(["14px", "14px"]);
  });
});
