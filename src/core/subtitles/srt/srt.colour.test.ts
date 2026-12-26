import { describe, expect, it } from "vitest";
import { NAMED_COLOURS } from "../../named-colours.ts";
import { cuesOf, run, runsOf } from "./testing/runs.ts";

const red = { colour: "#ff0000" };
const lime = { colour: "#00ff00" };

describe("SRT font colour", () => {
  it.each([
    ['color="#FF8800"', "#ff8800"],
    ["color='#f80'", "#ff8800"],
    ["color=#AbC", "#aabbcc"],
    ["COLOR=Red", "#ff0000"],
    ['color="rebeccapurple"', "#663399"],
    ["color=LightGoldenRodYellow", "#fafad2"],
    ['color="grey"', "#808080"],
    ['color="gray"', "#808080"],
    ['color="yellow"', "#ffff00"],
    ['color="cyan"', "#00ffff"],
    ['color = "#123456"', "#123456"],
    ['face="Arial" size="2" color="#123456"', "#123456"],
    ['bgcolor="red" color="blue"', "#0000ff"],
  ])("reads <font %s>", (attributes, colour) => {
    expect(runsOf(`<font ${attributes}>a</font>b`)).toEqual([
      run("a", { colour }),
      run("b"),
    ]);
  });

  it("reads tag names in any case", () => {
    expect(runsOf("<FONT color=red>a</Font>b")).toEqual([
      run("a", red),
      run("b"),
    ]);
  });

  it("goes back to the colour before at every closing tag", () => {
    expect(
      runsOf("<font color=red>a<font color=lime>b</font>c</font>d"),
    ).toEqual([run("a", red), run("b", lime), run("c", red), run("d")]);
  });

  it.each([
    'color="nonsense"',
    'color="ff0000"',
    'color="#ff00"',
    'color="#gg0000"',
    'color="transparent"',
    'color="currentcolor"',
    'color="constructor"',
    'color=""',
    "color",
    'bgcolor="lime"',
    'face="color=lime"',
    'face="Arial" size="2"',
  ])(
    "keeps the colour in force for <font %s>, with its own closing tag",
    (attributes) => {
      expect(
        runsOf(`<font color=red>a<font ${attributes}>b</font>c</font>d`),
      ).toEqual([run("abc", red), run("d")]);
    },
  );

  it("ignores an extra closing tag", () => {
    expect(runsOf("a</font><font color=red>b</font></font>c")).toEqual([
      run("a"),
      run("b", red),
      run("c"),
    ]);
  });

  it("carries a colour across lines and ends it with the Cue", () => {
    expect(cuesOf(["<font color=red>a", "b"], ["c"])).toEqual([
      [run("a\nb", red)],
      [run("c")],
    ]);
  });

  it("merges runs that name one colour differently", () => {
    expect(runsOf("<font color=red>a</font><font color=#F00>b</font>")).toEqual(
      [run("ab", red)],
    );
  });

  it("names the 148 CSS colours in lower case, as #rrggbb", () => {
    const entries = Object.entries(NAMED_COLOURS);

    expect(entries).toHaveLength(148);
    expect(
      entries.filter(
        ([name, value]) =>
          !/^[a-z]+$/.test(name) || !/^#[0-9a-f]{6}$/.test(value),
      ),
    ).toEqual([]);
  });
});
