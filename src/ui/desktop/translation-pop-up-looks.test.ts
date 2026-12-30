// How the Translation pop-up of the desktop UI looks, also with long and many
// texts (POP-11, UI-11). A 16:9 picture fills the window of 800 by 450 px.
import { describe, expect, it } from "vitest";

import { FakeTranslationSource } from "../../core/testing/fake-translation-source.ts";
import { contrast, reachable, textContrasts } from "../shared/testing/looks.ts";
import {
  article,
  clickText,
  connected,
  popUp,
  popUpBox,
  popUpButton,
  popUpWord,
  tab,
  tabPanel,
} from "../shared/testing/translation-pop-up.ts";
import { renderWithCues } from "./testing/render-pop-up.ts";

/** A dictionary with this name and a long article for "panic". */
function dictionaryNamed(name: string): FakeTranslationSource {
  const dictionary = new FakeTranslationSource({ id: name, name });
  dictionary.setArticles("panic", [article("panic", "a line\n".repeat(80))]);
  return dictionary;
}

/** What reaches beyond the left or the right edge of the pop-up. */
function overflowing(): Element[] {
  const { left, right } = popUpBox();
  return [...popUp.element().querySelectorAll("*")].filter((element) => {
    const box = element.getBoundingClientRect();
    return box.left < left || box.right > right;
  });
}

describe("many Tabs", () => {
  it("are all within reach, and leave room for the article", async () => {
    const names = Array.from({ length: 24 }, (_, at) => `Dictionary ${at}`);
    await renderWithCues({}, connected(...names.map(dictionaryNamed)));

    await clickText("panic");
    await expect.element(tabPanel).toBeVisible();

    expect(tabPanel.element().getBoundingClientRect().height).toBeGreaterThan(
      60,
    );
    for (const name of names) {
      expect(reachable(tab(name).element()), name).toBe(true);
    }
    expect(overflowing()).toEqual([]);
  });
});

describe("long texts", () => {
  it("wrap inside the panel, with the close button in reach", async () => {
    // One line of the Cue, but not of the panel.
    const word = "Donaudampfschifffahrts".repeat(2);
    const name = "Wörterbuch_der_deutschen_Sprache_".repeat(3);
    const dictionary = new FakeTranslationSource({ name });
    dictionary.setArticles(word, [article(word, word)]);
    await renderWithCues({ one: word }, connected(dictionary));

    await clickText(word);
    await expect.element(tabPanel).toBeVisible();
    await expect
      .poll(() => tabPanel.getByRole("article").elements())
      .toHaveLength(1);

    expect(overflowing()).toEqual([]);
    for (const part of [popUpWord, tab(name), tabPanel]) {
      const { scrollWidth, clientWidth } = part.element();
      expect(scrollWidth).toBe(clientWidth);
    }
    expect(reachable(popUpButton("Close").element())).toBe(true);
  });
});

describe("the contrast of the pop-up", () => {
  /** Demands the 4.5 of level AA for these texts and all others in it. */
  function expectReadable(texts: string[]): void {
    const contrasts = textContrasts(popUp.element());
    expect(Object.keys(contrasts)).toEqual(expect.arrayContaining(texts));
    for (const [text, ratio] of Object.entries(contrasts)) {
      expect(ratio, text).toBeGreaterThanOrEqual(4.5);
    }
  }

  it("keeps it readable without a dictionary", async () => {
    await renderWithCues();

    await clickText("panic");
    await expect.element(popUp).toBeVisible();

    expectReadable([
      "panic",
      "No dictionary is connected",
      "Connect a dictionary",
    ]);
  });

  it("keeps the Tabs and the article readable, and marks the chosen Tab", async () => {
    const [english, german] = ["English", "German"].map(dictionaryNamed);
    await renderWithCues({}, connected(english!, german!));

    await clickText("panic");
    await expect
      .poll(() => tabPanel.getByRole("article").elements())
      .toHaveLength(1);

    expectReadable(["panic", "English", "German"]);
    const [chosen, other] = ["English", "German"].map(
      (name) => getComputedStyle(tab(name).element()).backgroundColor,
    );
    expect(contrast(chosen!, other!)).toBeGreaterThanOrEqual(3);
  });

  // The shared code that lightens them is told the colour of the panel; this measures
  // the contrast on the panel as it is drawn.
  it("keeps the dark colours of an article readable", async () => {
    const colours = ["black", "navy", "darkgreen"];
    const body = colours
      .map((colour) => `<font color="${colour}">${colour}</font>`)
      .join(" ");
    const dictionary = new FakeTranslationSource({ name: "English" });
    dictionary.setArticles("panic", [
      { headword: "panic", contents: [{ contentType: "h", body }] },
    ]);
    await renderWithCues({}, connected(dictionary));

    await clickText("panic");
    await expect.element(tabPanel).toHaveTextContent(colours.join(" "));

    expectReadable(colours);
  });
});
