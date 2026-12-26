// How the Translation pop-up of the mobile UI looks, also with long and many texts
// (POP-11, POP-18, UI-11).
import { describe, expect, it } from "vitest";
import type { Locator } from "vitest/browser";

import { FakeTranslationSource } from "../../core/testing/fake-translation-source.ts";
import { reachable, textContrasts } from "../shared/testing/looks.ts";
import {
  article,
  connected,
  popUp,
  popUpButton,
  popUpWord,
  tab,
  tabPanel,
} from "../shared/testing/translation-pop-up.ts";
import {
  openArticle,
  openSheet,
  renderSheet,
  renderWithCues,
} from "./testing/sheet.ts";
import { controls, onScreen, SCREENS, tooSmall } from "./testing/targets.ts";

/** A dictionary with this name and a long article for "panic". */
function dictionaryNamed(name: string): FakeTranslationSource {
  const dictionary = new FakeTranslationSource({ id: name, name });
  dictionary.setArticles("panic", [article("panic", "a line\n".repeat(80))]);
  return dictionary;
}

/** Where a part of the sheet is in the window. */
const boxOf = (part: Locator) => part.element().getBoundingClientRect();

describe.each(SCREENS)("many Tabs on a screen of %i by %i px", (...screen) => {
  it("are all within reach, and leave room for the article", async () => {
    const names = Array.from({ length: 12 }, (_, at) => `Dictionary ${at}`);
    await renderWithCues({
      screen,
      wiring: connected(...names.map(dictionaryNamed)),
    });

    await openArticle();

    // Three lines and more.
    expect(tabPanel.element().getBoundingClientRect().height).toBeGreaterThan(
      100,
    );
    for (const name of names) {
      expect(reachable(tab(name).element()), name).toBe(true);
    }
  });
});

describe("the row of the Tabs", () => {
  /** More than fit into the row of an upright phone. */
  const several = () =>
    connected(
      ...["One", "Two", "Three"].map((name) =>
        dictionaryNamed(`${name} and its long name`),
      ),
    );
  const first = tab("One and its long name");

  it("begins in line with the Word above it", async () => {
    await renderWithCues({ wiring: several() });
    await openArticle();

    expect(boxOf(first).left).toBe(12);
  });

  it("stands apart from the Word beside it on a low screen, level with the button", async () => {
    await renderWithCues({ screen: [844, 390], wiring: several() });
    await openArticle();

    const tabs = boxOf(popUp.getByRole("tablist"));
    expect(tabs.left - boxOf(popUpWord).right).toBeGreaterThanOrEqual(8);
    const { top, bottom } = boxOf(first);
    expect(boxOf(popUpButton("Close"))).toMatchObject({ top, bottom });
  });
});

describe("an open Tab far down the row", () => {
  it("is in sight, chosen by the pop-up for its result (POP-10)", async () => {
    const empty = Array.from({ length: 12 }, (_, at) => {
      const name = `Dictionary ${at}`;
      return new FakeTranslationSource({ id: name, name });
    });
    await renderWithCues({
      wiring: connected(...empty, dictionaryNamed("Last")),
    });

    await openArticle();

    await expect.element(tab("Last")).toHaveAttribute("aria-selected", "true");
    expect(onScreen(tab("Last").element())).toBe(true);
  });
});

describe("everything a finger presses in the sheet (UI-11)", () => {
  it.each(SCREENS)("is large enough on %i by %i px", async (...screen) => {
    const failing = new FakeTranslationSource({ name: "D" });
    failing.fail("panic", {
      code: "dict.not-readable",
      params: { dictionary: "D" },
    });
    await renderWithCues({ screen, wiring: connected(failing) });
    await openSheet();
    await expect.element(popUpButton("Retry")).toBeVisible();

    // The Tab, "Retry" and the close button.
    expect(controls(popUp.element())).toHaveLength(3);
    expect(tooSmall()).toEqual([]);
  });

  it("is large enough without a dictionary", async () => {
    await renderSheet();

    expect(controls(popUp.element())).toHaveLength(2);
    expect(tooSmall()).toEqual([]);
  });
});

describe("the texts on the sheet", () => {
  // The shared code that lightens the colours is told the ground; this measures the
  // contrast on the sheet as it is drawn.
  it("are readable, also in the dark colours of an article", async () => {
    const colours = ["black", "navy", "darkgreen"];
    const body = colours
      .map((colour) => `<font color="${colour}">${colour}</font>`)
      .join(" ");
    const dictionary = new FakeTranslationSource({ name: "English" });
    dictionary.setArticles("panic", [
      { headword: "panic", contents: [{ contentType: "h", body }] },
    ]);
    await renderWithCues({ wiring: connected(dictionary) });
    await openSheet();
    await expect.element(tabPanel).toHaveTextContent(colours.join(" "));

    const contrasts = textContrasts(popUp.element());

    expect(Object.keys(contrasts)).toEqual(
      expect.arrayContaining(["panic", "English", ...colours]),
    );
    for (const [text, ratio] of Object.entries(contrasts)) {
      expect(ratio, text).toBeGreaterThanOrEqual(4.5);
    }
  });
});
