// The settings of the benchmarks and the options of a run (QA-19).
import { describe, expect, it } from "vitest";

import {
  checkSettings,
  parseRunArguments,
} from "../../scripts/benchmark/settings.ts";

/** Valid settings, which each test changes in one place. */
const valid = {
  entries: 1000,
  cues: 50,
  parseRepeats: 5,
  timeLimitMs: { linux: 60_000, android: 90_000 },
  budgetsMs: { linux: { import: 2500.5, parse: null }, android: {} },
};

describe("checkSettings", () => {
  it("gives valid settings back, also with budgets that are left out", () => {
    expect(checkSettings(valid)).toEqual({
      entries: 1000,
      cues: 50,
      parseRepeats: 5,
      timeLimitMs: { linux: 60_000, android: 90_000 },
      budgetsMs: { linux: { import: 2500.5, parse: null }, android: {} },
    });
  });

  it.each([
    ["no object", [], "it must be an object"],
    ["a size of 0", { ...valid, entries: 0 }, '"entries" must be'],
    ["a broken size", { ...valid, cues: 1.5 }, '"cues" must be'],
    ["a size as text", { ...valid, cues: "50" }, '"cues" must be'],
    [
      "no repeats",
      { ...valid, parseRepeats: undefined },
      '"parseRepeats" must',
    ],
    [
      "no time limit for a target",
      { ...valid, timeLimitMs: { linux: 1 } },
      '"timeLimitMs.android" must be',
    ],
    [
      "no budgets for a target",
      { ...valid, budgetsMs: { linux: {} } },
      '"budgetsMs.android" must be an object',
    ],
    [
      "a budget of 0",
      { ...valid, budgetsMs: { linux: { import: 0 }, android: {} } },
      '"budgetsMs.linux.import" must be a number above 0 or null',
    ],
    // Misspelled, it would never warn.
    [
      "a budget for no metric",
      { ...valid, budgetsMs: { linux: { imports: 1 }, android: {} } },
      '"budgetsMs.linux.imports" is unknown',
    ],
    ["an unknown setting", { ...valid, cue: 1 }, '"cue" is unknown'],
  ])("rejects %s and names the place", (_case, settings, message) => {
    expect(() => checkSettings(settings)).toThrow(
      `benchmarks/settings.json: ${message}`,
    );
  });
});

describe("parseRunArguments", () => {
  const defaults = { entries: 1000, cues: 50 };

  it("takes the target, and the sizes of the settings", () => {
    expect(parseRunArguments(["--target", "android"], defaults)).toEqual({
      target: "android",
      parameters: { entries: 1000, cues: 50 },
    });
  });

  it("takes other sizes from the options", () => {
    const argv = ["--target", "linux", "--entries", "30", "--cues", "7"];

    expect(parseRunArguments(argv, defaults)).toEqual({
      target: "linux",
      parameters: { entries: 30, cues: 7 },
    });
  });

  it.each([
    ["no target", [], "--target must be linux or android"],
    [
      "an unknown target",
      ["--target=ios"],
      "--target must be linux or android",
    ],
    [
      "a size that the generator refuses",
      ["--target=linux", "--entries=200001"],
      "--entries must be at most 200000",
    ],
  ])("rejects %s", (_case, argv, message) => {
    expect(() => parseRunArguments(argv, defaults)).toThrow(message);
  });
});
