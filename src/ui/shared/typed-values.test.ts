// How the values that a user types are read.
import { describe, expect, it } from "vitest";

import { parseOffset, parsePercent } from "./typed-values.ts";

describe("parsePercent", () => {
  // Neither clamped nor rounded: core does that.
  it.each([
    ["12", 12],
    ["-3", -3],
    ["+4.5", 4.5],
    ["5,34", 5.34],
    [".5", 0.5],
    ["5.", 5],
    ["  7  ", 7],
  ])("reads %j as %d", (text, percent) => {
    expect(parsePercent(text)).toBe(percent);
  });

  it.each([
    "",
    "   ",
    "-",
    ".",
    "1:30",
    "abc",
    "1e3",
    "1.2.3",
    "--1",
    "+ 1",
    "5 %",
    "0x10",
  ])("reads no value in %j", (text) => {
    expect(parsePercent(text)).toBeNull();
  });
});

describe("parseOffset", () => {
  it.each([
    ["23", 23_000],
    ["+23.25", 23_250],
    ["-4,5", -4_500],
    [".5", 500],
    ["23.", 23_000],
    ["  7  ", 7_000],
  ])("reads %j seconds as %i ms", (text, ms) => {
    expect(parseOffset(text)).toBe(ms);
  });

  it.each([
    ["1:23.5", 83_500],
    ["-1:23.5", -83_500],
    ["+1:23,5", 83_500],
    ["1:5", 65_000],
    ["90:00", 5_400_000],
    ["1:02:03", 3_723_000],
    ["100:00:00", 360_000_000],
  ])("reads %j, with colons, as %i ms", (text, ms) => {
    expect(parseOffset(text)).toBe(ms);
  });

  // toBe tells 0 from -0. A binary fraction holds 1.0005 only nearly.
  it.each([
    ["1.0005", 1001],
    ["-1.0005", -1001],
    ["1.00049", 1000],
    ["2,0015", 2002],
    ["0:59.9996", 60_000],
    ["-0", 0],
    ["-0.0004", 0],
  ])("rounds %j to %i whole milliseconds, half away from zero", (text, ms) => {
    expect(parseOffset(text)).toBe(ms);
  });

  it.each([
    "",
    "   ",
    "-",
    "+",
    ".",
    ",",
    "abc",
    "1e3",
    "1.2.3",
    "--1",
    "+ 1",
    "23 s",
    "0x10",
  ])("reads no value in %j, which is no number", (text) => {
    expect(parseOffset(text)).toBeNull();
  });

  // The largest safe integer is 9007199254740991.
  it("holds a value up to the last safe number of milliseconds", () => {
    expect(parseOffset("9007199254740.991")).toBe(Number.MAX_SAFE_INTEGER);
  });

  it.each([
    "9007199254740.992",
    "-9007199254740.992",
    "9999999999999:00:00",
    // More digits than a number holds exactly.
    "9".repeat(30),
  ])("reads no value in %j, which no millisecond precision holds", (text) => {
    expect(parseOffset(text)).toBeNull();
  });

  it.each([
    "1:75",
    "1:60",
    "1:60:00",
    "1:02:60",
    "1:",
    ":30",
    "1:2:3:4",
    "1.5:20",
  ])("reads no value in %j", (text) => {
    expect(parseOffset(text)).toBeNull();
  });
});
