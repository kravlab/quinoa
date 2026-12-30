import { describe, expect, it } from "vitest";
import { run, runsOf } from "./testing/runs.ts";

describe("SRT line break and other tags", () => {
  it.each(["<br>", "<br/>", "<br />", "<BR>"])(
    "reads %s as a line break",
    (tag) => {
      expect(runsOf(`a${tag}b`)).toEqual([run("a\nb")]);
    },
  );

  it.each([
    "<s>",
    "</s>",
    "</br>",
    "<ruby>",
    "</ruby>",
    '<span class="x">',
    "<c.yellow>",
    "<v Anna>",
    "<x-1/>",
    "<ix>",
    "</font >",
  ])("removes %s and keeps the text around it", (tag) => {
    expect(runsOf(`a${tag}b`)).toEqual([run("ab")]);
  });

  it.each([
    "1 < 2",
    "<3",
    "a << b",
    "<>",
    "< i>",
    "</ i>",
    "a <b",
    "<i",
    "-> <- =>",
    "<!x>",
    "a < b > c",
  ])("keeps %j, whose < starts no tag", (line) => {
    expect(runsOf(line)).toEqual([run(line)]);
  });

  it("does not take a tag to span lines", () => {
    expect(runsOf("<font", "color=red>a")).toEqual([run("<font\ncolor=red>a")]);
  });

  it("keeps a < before a tag as text", () => {
    expect(runsOf("<<i>a</i>")).toEqual([run("<"), run("a", { italic: true })]);
  });
});

describe("SRT ASS override blocks", () => {
  it.each(["{\\an8}", "{\\pos(1,2)\\i1}", "{\\}", "{\\c&H00FF00&}", "{\\<i>}"])(
    "removes %s whole",
    (block) => {
      expect(runsOf(`a${block}b`)).toEqual([run("ab")]);
    },
  );

  it("ends a block at the first closing brace", () => {
    expect(runsOf("{\\a}b}{\\c}d")).toEqual([run("b}d")]);
  });

  it.each(["{an8}", "{ \\an8}", "{}", "a {\\an8", "{\\", "{\\ {\\ {"])(
    "keeps %j as text",
    (line) => {
      expect(runsOf(line)).toEqual([run(line)]);
    },
  );

  it("still reads the tags after a block that is not closed", () => {
    expect(runsOf("{\\an8 <i>a</i>")).toEqual([
      run("{\\an8 "),
      run("a", { italic: true }),
    ]);
  });
});
