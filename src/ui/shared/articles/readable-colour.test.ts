// Which colour of a dictionary can be read on the dark panel, and what takes the
// place of one that cannot (UI-11). The expected values were worked out by hand from
// the formula of WCAG 2.2: on #1b1d22 a text needs a relative luminance of 0.2302.
import { expect, it } from "vitest";

import { readableColour } from "./readable-colour.ts";

it("turns black into the darkest grey that can be read", () => {
  expect(readableColour("rgb(0, 0, 0)")).toBe("rgb(132, 132, 132)");
});

// Every channel goes the same part of its way to white, so the hue stays.
it.each([
  ["navy", "rgb(126, 126, 191)"],
  ["darkgreen", "rgb(78, 147, 78)"],
])("lightens %s no more than it needs, in its hue", (dark, readable) => {
  expect(readableColour(dark)).toBe(readable);
});

it.each(["gold", "rgb(255, 128, 0)", "rgb(132, 132, 132)"])(
  "leaves %s as it is, which can be read",
  (colour) => {
    expect(readableColour(colour)).toBe(colour);
  },
);
