// Which colours an article content with markup takes over (POP-14): only what is
// surely one, whatever else a dictionary writes there.
import { describe, expect, it } from "vitest";

import { blocksOf, paragraph } from "./testing/blocks.ts";

describe("the colour of a font in HTML", () => {
  it.each([
    ["red", "red"],
    ["DarkGreen", "darkgreen"],
    ["#0f0", "rgb(0, 255, 0)"],
    ["#0066FF", "rgb(0, 102, 255)"],
    ["0066FF", "rgb(0, 102, 255)"],
    ["rgb(1, 2, 3)", "rgb(1, 2, 3)"],
  ])("is taken over: %s", (written, colour) => {
    expect(
      blocksOf("h", `a <font color="${written}">sudden</font> fear`),
    ).toEqual([paragraph("a ", { text: "sudden", colour }, " fear")]);
  });

  it.each([
    "",
    "nothing",
    "inherit",
    "initial",
    "currentcolor",
    "CanvasText",
    "transparent",
    "#ff000000",
    "rgba(255, 0, 0, 0.1)",
    "var(--panel)",
    "light-dark(red, blue)",
    "color-mix(in srgb, red, blue)",
    "url(https://example.com/)",
    "red; background: url(https://example.com/)",
    "constructor",
  ])("stays that of the text around it: '%s'", (written) => {
    expect(
      blocksOf(
        "h",
        `<font color="green">a <font color="${written}">sudden</font> fear</font>`,
      ),
    ).toEqual([paragraph({ text: "a sudden fear", colour: "green" })]);
  });
});
