// What is shown of an article content in the markup of Pango (g): the limited subset
// of POP-14.
import { describe, expect, it } from "vitest";

import { blocksOf, paragraph } from "./testing/blocks.ts";

describe("an article in the markup of Pango", () => {
  it("keeps its line breaks and the looks of the subset, and the text of the others", () => {
    expect(
      blocksOf(
        "g",
        "<b>1.</b> <i>med.</i>\n  <big>a</big><small>b</small><s>c</s><sub>d</sub><sup>e</sup><tt>f</tt><u>g</u> &#230;&amp;",
      ),
    ).toEqual([
      paragraph(
        { text: "1.", bold: true },
        " ",
        { text: "med.", italic: true },
        "\n  abcdefg æ&",
      ),
    ]);
  });

  it.each([
    ['foreground="blue"', { colour: "blue" }],
    ['fgcolor="#00f"', { colour: "rgb(0, 0, 255)" }],
    ["color='#0000FF'", { colour: "rgb(0, 0, 255)" }],
    ['weight="bold"', { bold: true }],
    ['font_weight="ultrabold"', { bold: true }],
    ['weight="heavy"', { bold: true }],
    ['weight="700"', { bold: true }],
    ['style="italic"', { italic: true }],
    ['font_style="oblique"', { italic: true }],
    ['foreground="var(--panel)" weight="light" size="x-large"', {}],
  ])("takes over the looks of a span: %s", (attributes, look) => {
    expect(blocksOf("g", `<span ${attributes}>one</span>`)).toEqual([
      paragraph({ text: "one", ...look }),
    ]);
  });
});
