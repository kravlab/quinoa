// Where the Translation pop-up of the desktop UI lies and how large it is
// (POP-16, POP-22). A 16:9 picture fills the window of 800 by 450 px.
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { FakeTranslationSource } from "../../core/testing/fake-translation-source.ts";
import { cuesOf } from "../shared/testing/cues.ts";
import { reachable } from "../shared/testing/looks.ts";
import {
  article,
  clickText,
  connected,
  popUp,
  popUpBox,
  popUpWord,
  tab,
  tabPanel,
} from "../shared/testing/translation-pop-up.ts";
import { middleOf } from "../shared/testing/words.ts";
import {
  renderWithCues,
  renderWithLongArticle,
} from "./testing/render-pop-up.ts";

/** How far a panel may lie from its Cue: beside it, not anywhere. */
const NEAR = 12;

describe("the panel and the Cue of its Word", () => {
  // The clicked Word is on the line that is not next to the panel.
  it("lies above the whole Cue for a Word of Track 1", async () => {
    await renderWithCues({ one: "first line\nsecond line\nlast words" });

    await clickText("words");
    await expect.element(popUp).toBeVisible();

    const gap = cuesOf(1).top() - popUpBox().bottom;
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(NEAR);
  });

  it("lies below the whole Cue for a Word of Track 2", async () => {
    await renderWithCues({ two: "first line\nsecond line\nlast words" });

    await clickText("first", 2);
    await expect.element(popUp).toBeVisible();

    const gap = popUpBox().top - cuesOf(2).bottom();
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(NEAR);
  });
});

describe("the panel and its Word, from left to right", () => {
  /** One line that is almost as wide as the window, yet fits with a wide font. */
  const line = "Leftmost of these words, the middle one, and the rightmost";

  /** Opens the pop-up for `word` and gives the middle of the Word. */
  async function openAt(word: string) {
    const { x } = middleOf(word);
    await clickText(word);
    await expect.element(popUpWord).toHaveTextContent(word);
    return x;
  }

  it("is centred on the Word", async () => {
    await renderWithCues({ one: line });

    const x = await openAt("middle");

    const { left, right } = popUpBox();
    expect((left + right) / 2).toBeCloseTo(x, 0);
  });

  it("shifts to stay in the video area at either edge", async () => {
    await renderWithCues({ one: line });

    expect(await openAt("Leftmost")).toBeLessThan(200);
    expect(popUpBox().left).toBeGreaterThanOrEqual(0);
    expect(popUpBox().left).toBeLessThan(NEAR);
    expect(popUpBox().width).toBeCloseTo(400, 0);

    expect(await openAt("rightmost")).toBeGreaterThan(600);
    expect(popUpBox().right).toBeLessThanOrEqual(800);
    expect(popUpBox().right).toBeGreaterThan(800 - NEAR);
    expect(popUpBox().width).toBeCloseTo(400, 0);
  });
});

describe("the height of the panel", () => {
  it("fits its content", async () => {
    const dictionary = new FakeTranslationSource({ name: "English" });
    dictionary.setArticles("panic", [article("panic", "sudden fear")]);
    await renderWithCues({}, connected(dictionary));

    await clickText("panic");
    await expect.element(tabPanel).toHaveTextContent("sudden fear");

    expect(popUpBox().height).toBeLessThan(200);
    const { scrollHeight, clientHeight } = tabPanel.element();
    expect(scrollHeight).toBe(clientHeight);
    expect(cuesOf(1).top() - popUpBox().bottom).toBeLessThan(NEAR);
  });

  it("is what a Cue that leaves less than half of the video area leaves", async () => {
    await renderWithLongArticle({ one: "1.\n2.\n3.\n4.\n5.\n6.\n7.\npanic" });
    const room = cuesOf(1).top();
    expect(room).toBeLessThan(200);

    await clickText("panic");
    await expect.element(tabPanel).toBeVisible();

    expect(popUpBox().top).toBeGreaterThanOrEqual(0);
    expect(popUpBox().bottom).toBeLessThanOrEqual(room);
    expect(popUpBox().height).toBeGreaterThan(room - NEAR);
  });

  it.each([
    [1, "Don't panic", "Keine"],
    [2, "Don't", "Keine panic"],
  ] as const)(
    "is at most half of the video area, for a Word of Track %i",
    async (track, one, two) => {
      await renderWithLongArticle({ one, two });

      await clickText("panic", track);
      await expect.element(tabPanel).toBeVisible();

      expect(popUpBox().height).toBeCloseTo(225, 0);
      if (track === 1) {
        expect(popUpBox().bottom).toBeLessThanOrEqual(cuesOf(1).top());
      } else {
        expect(popUpBox().top).toBeGreaterThanOrEqual(cuesOf(2).bottom());
      }
    },
  );

  it("scrolls a long article to its end, while the Word and the Tabs stay", async () => {
    await renderWithLongArticle();
    await clickText("panic");
    await expect.element(tabPanel).toBeVisible();
    /** How high the Word and a Tab stand, which scrolling must not change. */
    const tops = () =>
      [popUpWord, tab("English")].map(
        (part) => part.element().getBoundingClientRect().top,
      );
    const before = tops();

    await userEvent.wheel(tabPanel, { delta: { y: 10_000 } });

    const last = tabPanel.getByText(/a line/);
    await expect
      .poll(() => last.element().getBoundingClientRect().bottom)
      .toBeLessThanOrEqual(popUpBox().bottom);
    expect(tops()).toEqual(before);
    expect(reachable(tab("English").element())).toBe(true);
  });
});

describe("the width of the panel", () => {
  it("is 400 px, and 90 % of a video area too narrow for that", async () => {
    await renderWithCues();
    await clickText("panic");
    await expect.element(popUp).toBeVisible();
    expect(popUpBox().width).toBeCloseTo(400, 0);

    await page.viewport(420, 450);
    expect(popUpBox().width).toBeCloseTo(378, 0);
  });
});
