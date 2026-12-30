// What the Translation pop-up of the desktop UI lies over, and what gets the
// pointer beside it (POP-16). A 16:9 picture fills the window of 800 by 450 px.
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { panelElement } from "../shared/testing/locators.ts";
import { measured } from "../shared/testing/looks.ts";
import {
  clickText,
  popUp,
  popUpBox,
  popUpWord,
  tabPanel,
} from "../shared/testing/translation-pop-up.ts";
import {
  renderWithCues,
  renderWithLongArticle,
} from "./testing/render-pop-up.ts";

/**
 * Whether the pointer would hit the pop-up in the middle of where it and `other`
 * overlap, which they must.
 */
function liesOver(other: Element): boolean {
  const one = popUpBox();
  const two = other.getBoundingClientRect();
  const left = Math.max(one.left, two.left);
  const right = Math.min(one.right, two.right);
  const top = Math.max(one.top, two.top);
  const bottom = Math.min(one.bottom, two.bottom);
  expect(right - left).toBeGreaterThan(4);
  expect(bottom - top).toBeGreaterThan(4);
  const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
  return popUp.element().contains(hit);
}

describe("the pop-up", () => {
  it("lies over the control panel", async () => {
    await renderWithLongArticle({ two: "one\ntwo\n3\n4\n5\n6\n7\npanic" });

    await clickText("panic", 2);
    await expect.element(tabPanel).toBeVisible();

    expect(liesOver(panelElement())).toBe(true);
  });

  it("lies over the Notices", async () => {
    // The Word is near the right end, under the stack of Notices.
    const harness = await renderWithLongArticle({
      one: "one two three four five six seven eight nine panic",
    });
    await clickText("panic");
    await expect.element(tabPanel).toBeVisible();
    for (const name of ["1.txt", "2.txt", "3.txt"]) {
      harness.app.reportUnexpectedError(new Error(name));
    }

    await expect.element(page.getByRole("alert").first()).toBeInTheDocument();
    await measured();

    expect(liesOver(page.getByRole("alert").elements().at(-1)!)).toBe(true);
  });

  it("leaves the pointer to the Words beside it", async () => {
    // The last line of Track 2 is above the short panel, in the room that a
    // higher one would have.
    await renderWithCues({ two: "one\ntwo\nthree\nWort" });
    await clickText("panic");
    await expect.element(popUpWord).toHaveTextContent("panic");

    await clickText("Wort", 2);

    await expect.element(popUpWord).toHaveTextContent("Wort");
  });
});
