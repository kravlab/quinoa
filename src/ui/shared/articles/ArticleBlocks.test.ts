// How the blocks of an article are drawn (POP-14).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-svelte";

import type { ArticleBlock } from "./article-tree.ts";
import ArticleBlocks from "./ArticleBlocks.svelte";
import { list, paragraph } from "./testing/blocks.ts";

/** Draws these blocks on a page of their own. */
const renderBlocks = (...blocks: ArticleBlock[]) =>
  render(ArticleBlocks, { blocks, ground: "#1b1d22" });

/** How the text of exactly this run is drawn. */
const styleOf = (text: string) =>
  getComputedStyle(page.getByText(text, { exact: true }).element());

describe("a paragraph of an article", () => {
  it("is drawn with its line breaks and spaces, and as text whatever is in it", async () => {
    const { container } = await renderBlocks(
      paragraph("one\n  <b>two</b>"),
      paragraph("three"),
    );

    const [first, second] = page.getByRole("paragraph").elements();
    expect((first as HTMLElement).innerText).toBe("one\n  <b>two</b>");
    expect(container.querySelector("b")).toBeNull();
    expect(second!.getBoundingClientRect().top).toBeGreaterThan(
      first!.getBoundingClientRect().bottom,
    );
  });

  it("draws each run in its look, and only that run", async () => {
    await renderBlocks(
      paragraph(
        "plain ",
        { text: "bold", bold: true },
        { text: "italic", italic: true },
        { text: "green", colour: "rgb(0, 255, 0)" },
      ),
    );

    // No space comes in between them.
    expect(page.getByRole("paragraph").element().textContent).toBe(
      "plain bolditalicgreen",
    );
    expect(styleOf("bold").fontWeight).toBe("700");
    expect(styleOf("italic").fontStyle).toBe("italic");
    expect(styleOf("green").color).toBe("rgb(0, 255, 0)");
    for (const other of ["italic", "green"]) {
      expect(styleOf(other).fontWeight).toBe("400");
    }
    expect(styleOf("bold").fontStyle).toBe("normal");
    expect(styleOf("bold").color).not.toBe("rgb(0, 255, 0)");
  });

  it("lightens a colour that is too dark for the panel (UI-11)", async () => {
    await renderBlocks(paragraph({ text: "dark", colour: "navy" }));

    expect(styleOf("dark").color).toBe("rgb(126, 126, 191)");
  });

  it("sets phonetics apart, and says that it is a transcription", async () => {
    await renderBlocks(paragraph("one ", { text: "ˈpænɪk", phonetic: true }));

    expect(styleOf("ˈpænɪk").fontFamily).not.toBe(styleOf("one").fontFamily);
    await expect
      .element(page.getByText("ˈpænɪk"))
      .toHaveAttribute("lang", "und-fonipa");
    await expect
      .element(page.getByText("one", { exact: true }))
      .not.toHaveAttribute("lang");
  });
});

describe("a list of an article", () => {
  it("is one for a screen reader too, with its items indented and within each other", async () => {
    await renderBlocks(
      paragraph("above"),
      list(
        true,
        [paragraph("one"), list(false, [paragraph("inner")])],
        [paragraph("two")],
      ),
    );

    const lists = page.getByRole("list");
    expect(lists.elements().map((each) => each.localName)).toEqual([
      "ol",
      "ul",
    ]);
    expect(lists.nth(0).getByRole("listitem").elements()).toHaveLength(3);
    /** Where the text of exactly this element begins. */
    const leftOf = (text: string) =>
      page.getByText(text, { exact: true }).element().getBoundingClientRect()
        .left;
    expect(leftOf("one")).toBeGreaterThan(leftOf("above"));
    expect(leftOf("inner")).toBeGreaterThan(leftOf("one"));
  });
});
