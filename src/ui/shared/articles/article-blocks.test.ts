// What is shown of an article content that is plain text (POP-14).
import { describe, expect, it } from "vitest";

import { blocksOf, paragraph } from "./testing/blocks.ts";

describe("a plain text (m, l, y)", () => {
  it.each(["m", "l", "y"] as const)(
    "is one paragraph as it was written, with its line breaks: %s",
    (contentType) => {
      expect(blocksOf(contentType, "1. a <b>fear\n   2. a flight")).toEqual([
        paragraph("1. a <b>fear\n   2. a flight"),
      ]);
    },
  );

  it("is nothing when there is nothing to see in it", () => {
    expect(blocksOf("m", " \n\u00a0\t\r\n")).toEqual([]);
  });

  it("loses the empty lines around it, and the marks of Windows lines", () => {
    expect(blocksOf("m", "\r\n \r\n  one\r\n\r\ntwo \r\n")).toEqual([
      paragraph("  one\n\ntwo"),
    ]);
  });
});

describe("a phonetic text (t)", () => {
  it("is a paragraph marked as phonetics", () => {
    expect(blocksOf("t", "ˈpænɪk\npəˈnɪk")).toEqual([
      paragraph({ text: "ˈpænɪk\npəˈnɪk", phonetic: true }),
    ]);
  });
});
