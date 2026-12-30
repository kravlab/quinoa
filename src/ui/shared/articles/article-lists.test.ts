// What is shown of the lists of an article content in HTML (POP-14).
import { describe, expect, it } from "vitest";

import type { ArticleBlock } from "./article-tree.ts";
import { blocksOf, list, paragraph } from "./testing/blocks.ts";

describe("a list", () => {
  it("has its items, which hold paragraphs and other lists", () => {
    expect(
      blocksOf(
        "h",
        `a
        <ol>
          <li><b>one</b></li>
          <li>two
            <ul><li>three</ul>
            four
          <li><p>five<p>six</li>
        </ol>
        b`,
      ),
    ).toEqual([
      paragraph("a"),
      list(
        true,
        [paragraph({ text: "one", bold: true })],
        [
          paragraph("two"),
          list(false, [paragraph("three")]),
          paragraph("four"),
        ],
        [paragraph("five"), paragraph("six")],
      ),
      paragraph("b"),
    ]);
  });

  it("keeps the order of what does not stand in an item, and loses empty items", () => {
    expect(
      blocksOf(
        "h",
        "<ul>a<li>b</li><li> </li><ul><li>c</li></ul>d</ul><ol><li></li></ol>e",
      ),
    ).toEqual([
      list(
        false,
        [paragraph("a")],
        [paragraph("b")],
        [list(false, [paragraph("c")]), paragraph("d")],
      ),
      paragraph("e"),
    ]);
  });

  it("goes no deeper than the sixth level, on which the items of deeper ones stand", () => {
    /** Markup whose lists stand in each other from this level down to the eighth. */
    const deep = (level: number): string =>
      level > 8
        ? "<li>last</li>"
        : `<li>${level}<ul>${deep(level + 1)}</ul></li><li>after ${level}</li>`;

    /** The list that is to be drawn of it at this level. */
    const level = (at: number): ArticleBlock =>
      at < 6
        ? list(
            false,
            [paragraph(String(at)), level(at + 1)],
            [paragraph(`after ${at}`)],
          )
        : list(
            false,
            ...["6", "7", "8", "last", "after 8", "after 7", "after 6"].map(
              (text) => [paragraph(text)],
            ),
          );
    expect(blocksOf("h", `<ul>${deep(1)}</ul>`)).toEqual([level(1)]);
  });

  it("without a list around it is a paragraph", () => {
    expect(blocksOf("h", "<li>a<li>b")).toEqual([
      paragraph("a"),
      paragraph("b"),
    ]);
  });
});
