// What is shown of an article content of which POP-14 wants only the text (k, w, n).
import { describe, expect, it } from "vitest";

import { blocksOf, paragraph } from "./testing/blocks.ts";

describe("an article of PowerWord (k)", () => {
  it("is the text of its elements and CDATA sections, each on a line", () => {
    expect(
      blocksOf(
        "k",
        "<词典><单词原型><![CDATA[ panic ]]></单词原型>\n" +
          "<CX>\n<DX><![CDATA[n.]]></DX><JX>a &lt;sudden&gt; fear</JX></CX><TP/></词典>",
      ),
    ).toEqual([paragraph("panic\nn.\na <sudden> fear")]);
  });

  it("loses the marks of PowerWord within a text, but no other braces", () => {
    expect(
      blocksOf(
        "k",
        "<JX><![CDATA[&b{a &I{sudden}} fear {or &x{alarm}} & more}]]></JX>",
      ),
    ).toEqual([paragraph("a sudden fear {or alarm} & more}")]);
  });
});

describe("an article of MediaWiki (w)", () => {
  it.each([
    [
      "bold and italic",
      "a '''sudden''' ''fear'', '''''both''''' it's",
      "a sudden fear, both it's",
    ],
    ["headings", "== Noun ==\nfear\n===Use===\n= a", "Noun\nfear\nUse\n= a"],
    [
      "links",
      "[[fear]] [[fear|a fear]]s [https://example.com/ a page] [https://example.com/] [a] [[File:a.png|thumb|b]][[Category:c]]",
      "fear a fears a page https://example.com/ [a]",
    ],
    [
      "lists",
      "* one\n** two\n# three\n; four\n: five",
      "one\ntwo\nthree\nfour\nfive",
    ],
    [
      "templates",
      "{{noun}} {{context|old|lang=en}} {{a|{{b|fear}}}}",
      "noun old, en fear",
    ],
    ["tags", "a<br/>b <sub>c</sub><!-- d --> &lt;e&gt; &amp;", "a\nb c <e> &"],
  ])("loses its markup and keeps its text: %s", (_, body, text) => {
    expect(blocksOf("w", body)).toEqual([paragraph(text)]);
  });
});

describe("an article of WordNet (n)", () => {
  it("is the text of its elements, each on a line", () => {
    expect(
      blocksOf(
        "n",
        "<type>n</type><wordgroup><word>panic</word><word>scare</word></wordgroup><gloss>a fear {1} &amp; more</gloss>",
      ),
    ).toEqual([paragraph("n\npanic\nscare\na fear {1} & more")]);
  });
});
