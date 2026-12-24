import { describe, expect, it } from "vitest";
import { run, runsOf } from "./testing/runs.ts";

describe("SRT entities", () => {
  it.each([
    ["&amp;", "&"],
    ["&lt;", "<"],
    ["&gt;", ">"],
    ["&quot;", '"'],
    ["&apos;", "'"],
    ["&nbsp;", "\u00a0"],
    ["&lrm;", "\u200e"],
    ["&rlm;", "\u200f"],
    ["&#65;", "A"],
    ["&#0065;", "A"],
    ["&#x41;", "A"],
    ["&#x1F600;", "\u{1f600}"],
    ["&#1114111;", "\u{10ffff}"],
  ])("reads %s", (entity, character) => {
    expect(runsOf(`a${entity}b`)).toEqual([run(`a${character}b`)]);
  });

  it.each([
    "&",
    "&;",
    "&amp",
    "& amp;",
    "&AMP;",
    "&Lt;",
    "&copy;",
    "&constructor;",
    "&#;",
    "&#x;",
    "&#X41;",
    "&#-1;",
    "&#12a;",
    "&#0;",
    "&#x0;",
    "&#55296;",
    "&#xDFFF;",
    "&#1114112;",
    `&#${"9".repeat(400)};`,
  ])("keeps %j as text", (text) => {
    expect(runsOf(`a${text}b`)).toEqual([run(`a${text}b`)]);
  });

  it("decodes once: what comes out is not read again", () => {
    expect(runsOf("&amp;lt; &lt;i&gt; &amp;#65; &#38;amp; &#92;N")).toEqual([
      run("&lt; <i> &#65; &amp; \\N"),
    ]);
  });

  it("does not put together an entity split by a tag", () => {
    expect(runsOf("&am<s>p; \\<s>N")).toEqual([run("&amp; \\N")]);
  });
});

describe("SRT escapes", () => {
  it.each([
    ["\\N", "\n"],
    ["\\n", "\n"],
    ["\\h", "\u00a0"],
  ])("reads %s", (escape, character) => {
    expect(runsOf(`a${escape}b`)).toEqual([run(`a${character}b`)]);
  });

  it.each(["\\H", "\\t", "\\", "a\\\\b"])("keeps %j as text", (text) => {
    expect(runsOf(text)).toEqual([run(text)]);
  });
});
