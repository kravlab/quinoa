// The Translation pop-up of the desktop UI: how it opens, and what it shows while
// no dictionary is connected (POP-7, POP-11, POP-12).
import { describe, expect, it } from "vitest";

import { read } from "../../core/observable.ts";
import {
  clickText,
  popUp,
  popUpButton,
  popUpWord,
  renderWithCues,
} from "./testing/translation-pop-up.ts";

describe("a click on a Word", () => {
  it.each([
    [1, "Don't"],
    [2, "Panik"],
  ] as const)(
    "of Track %i opens the pop-up, which names it",
    async (track, word) => {
      await renderWithCues();
      expect(popUp.elements()).toEqual([]);

      await clickText(word, track);

      await expect.element(popUpWord).toHaveTextContent(word);
      await expect.element(popUp).toHaveAccessibleName(word);
    },
  );
});

describe("the pop-up without a dictionary (POP-12)", () => {
  it("says so, and its button opens the dictionary settings", async () => {
    const { app } = await renderWithCues();
    await clickText("panic");
    await expect
      .element(popUp.getByText("No dictionary is connected"))
      .toBeVisible();

    await popUpButton("Connect a dictionary").click();

    await expect.element(popUp).not.toBeInTheDocument();
    expect(read(app.openPanel)).toBe("dictionaries");
  });
});
