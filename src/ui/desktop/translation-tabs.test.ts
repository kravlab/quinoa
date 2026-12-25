// The Tabs of the Translation pop-up of the desktop UI (POP-11, POP-16, ARCH-17).
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { FakeTranslationSource } from "../../core/testing/fake-translation-source.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { srtText } from "../../core/testing/srt-text.ts";
import {
  article,
  clickText,
  connected,
  popUp,
  popUpWord,
  renderWithCues,
  tab,
  tabPanel,
} from "./testing/translation-pop-up.ts";

/** The desktop UI with two dictionaries, before any click on a Word. */
async function renderWithDictionaries() {
  const english = new FakeTranslationSource({ id: "en", name: "English" });
  const german = new FakeTranslationSource({ id: "de", name: "German" });
  const harness = await renderWithCues({}, connected(english, german));
  return { harness, english, german };
}

describe("the Tabs", () => {
  it("are one per dictionary, open on the first, with its articles", async () => {
    const { english } = await renderWithDictionaries();
    english.setArticles("panic", [
      article("panic", "sudden fear\nand flight"),
      article("Panic, the", "an event"),
    ]);

    await clickText("panic");

    await expect
      .element(tab("English"))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(tab("German"))
      .toHaveAttribute("aria-selected", "false");
    await expect.element(tabPanel).toHaveAccessibleName("English");
    const articles = tabPanel.getByRole("article");
    await expect.poll(() => articles.elements()).toHaveLength(2);
    await expect
      .element(articles.nth(1).getByRole("heading"))
      .toHaveTextContent("Panic, the");
    // The line break of the article is one on the screen.
    expect((articles.nth(0).element() as HTMLElement).innerText).toMatch(
      /^panic\s+sudden fear\nand flight$/,
    );
  });

  it("show what the clicked one found", async () => {
    const { english, german } = await renderWithDictionaries();
    english.setArticles("panic", [article("panic", "sudden fear")]);
    german.setArticles("panic", [article("panic", "die Panik")]);
    await clickText("panic");
    await expect.element(tabPanel).toHaveTextContent("panic sudden fear");

    await tab("German").click();

    await expect
      .element(tab("German"))
      .toHaveAttribute("aria-selected", "true");
    await expect.element(tabPanel).toHaveAccessibleName("German");
    await expect.element(tabPanel).toHaveTextContent("panic die Panik");
  });
});

describe("a click on another Word (POP-8)", () => {
  it("replaces what is shown, from the first Tab again", async () => {
    const { english, german } = await renderWithDictionaries();
    german.setArticles("panic", [article("panic", "die Panik")]);
    english.setArticles("Keine", [article("kein", "no")]);
    await clickText("panic");
    await tab("German").click();
    await expect.element(tabPanel).toHaveTextContent("panic die Panik");

    await clickText("Keine", 2);

    await expect.element(popUpWord).toHaveTextContent("Keine");
    await expect.element(tabPanel).toHaveAccessibleName("English");
    await expect.element(tabPanel).toHaveTextContent("kein no");
  });
});

describe("a Tab, each on its own", () => {
  it("says that its lookup goes on, and then that nothing was found", async () => {
    const { english, german } = await renderWithDictionaries();
    english.holdLookups();
    german.setArticles("panic", [article("panic", "die Panik")]);

    await clickText("panic");
    await expect.element(tabPanel).toHaveTextContent("Looking up…");

    await tab("German").click();
    await expect.element(tabPanel).toHaveTextContent("panic die Panik");

    await tab("English").click();
    await expect.element(tabPanel).toHaveTextContent("Looking up…");
    english.lookups[0]!.release();
    await expect.element(tabPanel).toHaveTextContent("Not found");
  });

  it("says why its lookup failed, and runs the action of that", async () => {
    const { harness, english } = await renderWithDictionaries();
    english.fail("panic", { code: "app.unexpected-error", params: {} });

    await clickText("panic");

    await expect
      .element(tabPanel.getByText("Something went wrong."))
      .toBeVisible();
    await tabPanel.getByRole("button", { name: "Reload" }).click();
    expect(harness.reloads).toBe(1);
  });
});

describe("the keys in the list of Tabs", () => {
  it("choose the next and the previous Tab, around the ends", async () => {
    await renderWithDictionaries();
    await clickText("panic");
    await tab("English").click();

    for (const [key, name] of [
      ["ArrowRight", "German"],
      ["ArrowRight", "English"],
      ["ArrowLeft", "German"],
      ["Home", "English"],
      ["End", "German"],
    ] as const) {
      await userEvent.keyboard(`[${key}]`);
      await expect.element(tab(name)).toHaveFocus();
      await expect.element(tabPanel).toHaveAccessibleName(name);
    }
  });

  // They are also the keys of Cue navigation, whose seek closes it (POP-8).
  it("leave the video where it is, and the pop-up open", async () => {
    const { harness } = await renderWithDictionaries();
    // A Cue before and after the shown one, so that each arrow has a target.
    const cues = srtText([
      { startMs: 200, endMs: 800, text: "Before" },
      { startMs: 1_000, endMs: 60_000, text: "Don't panic" },
      { startMs: 70_000, endMs: 80_000, text: "After" },
    ]);
    await harness.pickFile(1, srtFile("c.srt", cues));
    await clickText("panic");
    await tab("English").click();

    for (const [key, name] of [
      ["ArrowRight", "German"],
      ["ArrowLeft", "English"],
    ] as const) {
      await userEvent.keyboard(`[${key}]`);
      expect(read(harness.engine.playback).timeMs).toBe(2_000);
      expect(popUp.elements()).toHaveLength(1);
      await expect.element(tab(name)).toHaveAttribute("aria-selected", "true");
    }
  });

  it("reach only the chosen Tab with Tab, and then what it shows", async () => {
    await renderWithDictionaries();
    await clickText("panic");
    await tab("English").click();

    // From there the keyboard can scroll it.
    await userEvent.keyboard("{Tab}");
    await expect.element(tabPanel).toHaveFocus();

    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    await expect.element(tab("English")).toHaveFocus();
  });
});
