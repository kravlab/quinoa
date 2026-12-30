// The articles that a Tab of the Translation pop-up of the desktop UI shows, and
// their Headwords (POP-11).
import { describe, expect, it } from "vitest";

import { FakeTranslationSource } from "../../core/testing/fake-translation-source.ts";
import type { Article } from "../../core/translation/translation-source.ts";
import {
  article,
  clickText,
  connected,
  tabPanel,
} from "../shared/testing/translation-pop-up.ts";
import { renderWithCues } from "./testing/render-pop-up.ts";

/** The articles in the open Tab. */
const articles = tabPanel.getByRole("article");

/** The desktop UI with "panic" clicked, for which a dictionary has these articles. */
async function withArticles(...found: Article[]): Promise<void> {
  const dictionary = new FakeTranslationSource({ name: "English" });
  dictionary.setArticles("panic", found);
  await renderWithCues({}, connected(dictionary));
  await clickText("panic");
  await expect.poll(() => articles.elements()).toHaveLength(found.length);
}

describe("the Headword above an article", () => {
  it("is there only when it differs from the Word as written", async () => {
    await withArticles(
      article("panic", "sudden fear"),
      article("Panic", "a surname"),
    );

    await expect.element(articles.nth(0)).toHaveTextContent("sudden fear");
    expect(articles.nth(0).getByRole("heading").elements()).toEqual([]);
    await expect
      .element(articles.nth(1).getByRole("heading"))
      .toHaveTextContent("Panic");
  });

  it("is there for an article that has nothing else to show", async () => {
    await withArticles({ headword: "panic", contents: [] });

    await expect
      .element(articles.getByRole("heading"))
      .toHaveTextContent("panic");
  });

  it("is there for an article whose contents have nothing to see in them", async () => {
    await withArticles({
      headword: "panic",
      contents: [
        { contentType: "h", body: "<p>&nbsp;</p><script>one()</script>" },
        { contentType: "m", body: "\n" },
      ],
    });

    await expect
      .element(articles.getByRole("heading"))
      .toHaveTextContent("panic");
    expect(articles.getByRole("paragraph").elements()).toEqual([]);
  });

  it("names the article also where it does not stand above it", async () => {
    await withArticles(
      article("panic", "sudden fear"),
      article("Panic", "a surname"),
    );

    await expect.element(articles.nth(0)).toHaveAccessibleName("panic");
    await expect.element(articles.nth(1)).toHaveAccessibleName("Panic");
  });
});

describe("an article with markup", () => {
  it("is drawn by its type, without the markup (POP-14)", async () => {
    await withArticles({
      headword: "panic",
      contents: [
        { contentType: "h", body: "a <b>sudden</b> &amp; big fear" },
        { contentType: "m", body: "a <b>flight</b>" },
      ],
    });

    await expect
      .element(articles)
      .toHaveTextContent("a sudden & big feara <b>flight</b>");
    expect(
      getComputedStyle(articles.getByText("sudden", { exact: true }).element())
        .fontWeight,
    ).toBe("700");
  });
});

describe("an article with several contents", () => {
  it("shows them one below another, in their order", async () => {
    await withArticles({
      headword: "panic",
      contents: [
        { contentType: "t", body: "ˈpænɪk" },
        { contentType: "m", body: "sudden fear" },
        { contentType: "m", body: "a flight" },
      ],
    });

    const shown = ["ˈpænɪk", "sudden fear", "a flight"].map((text) =>
      articles.getByText(text, { exact: true }).element(),
    );
    const boxes = shown.map((each) => each.getBoundingClientRect());
    expect(boxes[1]!.top).toBeGreaterThanOrEqual(boxes[0]!.bottom);
    expect(boxes[2]!.top).toBeGreaterThanOrEqual(boxes[1]!.bottom);
  });
});
