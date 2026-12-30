// What becomes of an article content that is broken, or too much: something is shown,
// and soon, whatever a dictionary holds.
import { describe, expect, it } from "vitest";

import { blocksOf, paragraph } from "./testing/blocks.ts";

/** The time in ms that a test here may take; without a limit they take far more. */
const SOON = { timeout: 2_000 };

describe("an article content with markup", () => {
  it.each(["h", "g", "x"] as const)(
    "keeps its text when elements stand too deep in each other: %s",
    SOON,
    (contentType) => {
      expect(
        blocksOf(contentType, `${"<b>".repeat(50_000)}one<br/>two &amp;`),
      ).toEqual([paragraph("one\ntwo &")]);
    },
  );

  it("keeps its text when many looks go on in every paragraph", SOON, () => {
    const fonts = Array.from(
      { length: 90 },
      (_, at) => `<font color="#0000${at + 10}">`,
    );

    const blocks = blocksOf(
      "h",
      `<p>${fonts.join("")}${"one<p>".repeat(10_000)}`,
    );

    expect(blocks).toEqual([paragraph("one\n".repeat(10_000).trim())]);
  });

  it("keeps its looks when it is long and its paragraphs are not closed", () => {
    expect(blocksOf("h", "<p>one <b>two</b>".repeat(5_000))).toEqual(
      Array.from({ length: 5_000 }, () =>
        paragraph("one ", { text: "two", bold: true }),
      ),
    );
  });
});
