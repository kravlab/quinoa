// What is shown of an article content in HTML (h): the limited subset of POP-14.
import { describe, expect, it } from "vitest";

import { blocksOf, paragraph } from "./testing/blocks.ts";

describe("bold and italic of HTML", () => {
  it("are taken over, also within each other", () => {
    expect(blocksOf("h", "a <b>big <i>sudden</i></b> <em>fear</em>")).toEqual([
      paragraph(
        "a ",
        { text: "big ", bold: true },
        { text: "sudden", bold: true, italic: true },
        " ",
        { text: "fear", italic: true },
      ),
    ]);
  });
});

describe("what a browser draws bold or italic without a word about it", () => {
  it.each(["h1", "h6", "strong"])("is bold: %s", (name) => {
    expect(blocksOf("h", `<${name}>fear</${name}>`)).toEqual([
      paragraph({ text: "fear", bold: true }),
    ]);
  });

  it.each(["cite", "dfn", "var", "address"])("is italic: %s", (name) => {
    expect(blocksOf("h", `<${name}>fear</${name}>`)).toEqual([
      paragraph({ text: "fear", italic: true }),
    ]);
  });

  it("puts a heading on a line of its own", () => {
    expect(blocksOf("h", "a<h3>Noun</h3>fear")).toEqual([
      paragraph("a"),
      paragraph({ text: "Noun", bold: true }),
      paragraph("fear"),
    ]);
  });
});

describe("the style of an element of HTML", () => {
  it.each([
    ["color: #f00", { colour: "rgb(255, 0, 0)" }],
    ["COLOR:RED !important;", { colour: "red" }],
    ["color: var(--panel); font-weight: bold", { bold: true }],
    ["font-weight: 600", { bold: true }],
    ["font-weight: bolder", { bold: true }],
    ["font-style: italic", { italic: true }],
    ["font-style: oblique", { italic: true }],
    ["font: italic bold 12px serif", { bold: true, italic: true }],
  ])("gives its colour, weight and font style: %s", (style, look) => {
    expect(
      blocksOf("h", `a <span style="${style}">sudden</span> fear`),
    ).toEqual([paragraph("a ", { text: "sudden", ...look }, " fear")]);
  });

  it("gives nothing else", () => {
    expect(
      blocksOf(
        "h",
        '<p style="background: url(https://example.com/); position: fixed; display: none">fear</p>',
      ),
    ).toEqual([paragraph("fear")]);
  });

  it("can take back what the elements around it, or it itself, stand for", () => {
    expect(
      blocksOf(
        "h",
        '<b>a <span style="font-weight: normal">sudden</span></b> <i style="font-style: normal">fear</i>',
      ),
    ).toEqual([paragraph({ text: "a ", bold: true }, "sudden fear")]);
  });
});

describe("paragraphs and line breaks of HTML", () => {
  it("are taken over, also within a look, and an empty one is not", () => {
    expect(
      blocksOf(
        "h",
        "one<br> two<p>three</p> <p>&nbsp;</p><i>four<div>five<br></div></i>six",
      ),
    ).toEqual([
      paragraph("one\ntwo"),
      paragraph("three"),
      paragraph({ text: "four", italic: true }),
      paragraph({ text: "five", italic: true }),
      paragraph("six"),
    ]);
  });
});

describe("an element of HTML that the subset does not have", () => {
  it("leaves its text, and none of its links and attributes", () => {
    expect(
      blocksOf(
        "h",
        'see <a href="bword://fear" onclick="run()">fear</a>, <kbd>x</kbd><sup title="two">2</sup>',
      ),
    ).toEqual([paragraph("see fear, x2")]);
  });

  it.each([
    "<script>one()</script>",
    "<style>p { color: red }</style>",
    "<title>one</title>",
    "<template><b>one</b></template>",
    '<iframe src="https://example.com/">one</iframe>',
    '<object data="https://example.com/">one</object>',
    '<svg><text x="1">one</text></svg>',
    '<video src="https://example.com/v">one</video>',
    '<audio src="https://example.com/a">one</audio>',
    "<canvas>one</canvas>",
  ])("goes whole when its text is none of the article: %s", (element) => {
    expect(blocksOf("h", `fear${element}`)).toEqual([paragraph("fear")]);
  });
});

describe("a table of HTML", () => {
  it("is a paragraph for each row, with a space between its cells", () => {
    expect(
      blocksOf(
        "h",
        "<table><tr><th>noun</th><td>fear</td></tr><tr><td>verb</td><td>fears</td></tr></table>",
      ),
    ).toEqual([
      paragraph({ text: "noun", bold: true }, " fear"),
      paragraph("verb fears"),
    ]);
  });
});

describe("white space of HTML", () => {
  it("collapses, across elements too, and goes at both ends", () => {
    expect(blocksOf("h", " \n<b> sudden\n\t</b> \r\n fear <i> </i>\n")).toEqual(
      [paragraph({ text: "sudden ", bold: true }, "fear")],
    );
  });

  it("stays as it is in a pre, and only there", () => {
    expect(blocksOf("h", "<pre>a\n  <b>b</b></pre>c\n  d")).toEqual([
      paragraph("a\n  ", { text: "b", bold: true }),
      paragraph("c d"),
    ]);
  });
});
