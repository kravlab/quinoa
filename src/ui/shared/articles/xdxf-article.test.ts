// What is shown of an article content in XDXF (x): the limited subset of POP-14.
import { describe, expect, it } from "vitest";

import { blocksOf, paragraph } from "./testing/blocks.ts";

describe("an article in XDXF", () => {
  it("keeps its line breaks and its looks", () => {
    expect(
      blocksOf(
        "x",
        '<b>1.</b> <c c="green">med.</c> fear\n  <i>a <u>flight</u></i><br/>2. panic',
      ),
    ).toEqual([
      paragraph(
        { text: "1.", bold: true },
        " ",
        { text: "med.", colour: "green" },
        " fear\n  ",
        { text: "a flight\n", italic: true },
        "2. panic",
      ),
    ]);
  });

  it("puts its key phrases, definitions and examples below one another", () => {
    expect(
      blocksOf(
        "x",
        "<ar><k>panic</k><def><gr>noun</gr><def><deftext>fear</deftext>" +
          "<ex><ex_orig>in panic</ex_orig><ex_tran>in Panik</ex_tran></ex></def>" +
          "<def><deftext>a flight</deftext></def><etm>old</etm></def></ar>",
      ),
    ).toEqual([
      paragraph({ text: "panic", bold: true }),
      paragraph({ text: "noun", italic: true }),
      paragraph("fear"),
      paragraph({ text: "in panic", italic: true }),
      paragraph({ text: "in Panik", italic: true }),
      paragraph("a flight"),
      paragraph("old"),
    ]);
  });

  it("parts a blockquote, and leaves no empty lines between blocks", () => {
    expect(
      blocksOf(
        "x",
        "<k>panic</k>\none\n<blockquote>two</blockquote>\n<blockquote><ex>three</ex></blockquote>\n",
      ),
    ).toEqual([
      paragraph({ text: "panic", bold: true }),
      paragraph("one"),
      paragraph("two"),
      paragraph({ text: "three", italic: true }),
    ]);
  });

  it("leaves the text of a link and of a comment, and a colour without a name", () => {
    expect(
      blocksOf(
        "x",
        '<kref k="fear">a fear</kref> <iref href="https://example.com/">b</iref> <co>c</co> <c>d</c>',
      ),
    ).toEqual([paragraph("a fear b c d")]);
  });

  it("leaves the name of a resource file out, but not the text of a newer draft", () => {
    expect(
      blocksOf(
        "x",
        'a<rref>panic.wav</rref> <rref type="audio/opus" lctn="panic.ogg">b</rref>',
      ),
    ).toEqual([paragraph("a b")]);
  });

  it("reads entities, and what a CDATA section holds as text", () => {
    expect(
      blocksOf("x", "&lt;a&gt; &#230;&apos;<![CDATA[<b> & &amp;]]> c"),
    ).toEqual([paragraph("<a> æ'<b> & &amp; c")]);
  });

  it("does not go on in an element that is closed at once", () => {
    expect(blocksOf("x", 'a<k/>b<c c="red" />c<br />d<i/>e')).toEqual([
      paragraph("a"),
      paragraph("bc\nde"),
    ]);
  });

  it.each([
    ["k", { bold: true }],
    ["dtrn", { bold: true }],
    ["mrkd", { bold: true }],
    ["ex", { italic: true }],
    ["abr", { italic: true }],
    ["abbr", { italic: true }],
    ["gr", { italic: true }],
    ["pos", { italic: true }],
    ["tr", { phonetic: true }],
  ])("sets apart what XDXF names: %s", (name, look) => {
    expect(blocksOf("x", `<${name}>one</${name}>`)).toEqual([
      paragraph({ text: "one", ...look }),
    ]);
  });
});
