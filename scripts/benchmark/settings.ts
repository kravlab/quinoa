// What a run of the benchmarks is set up with: benchmarks/settings.json and the
// options of the command (QA-19).
import { parseArgs } from "node:util";

import { parseArguments } from "../benchmark-data.ts";
import type { BenchmarkParameters } from "./manifest.ts";
import { METRICS, type Metric } from "./metrics.ts";

/** Where the benchmarks run. */
const TARGETS = ["linux", "android"] as const;

export type Target = (typeof TARGETS)[number];

/** The most that each metric should take; without a budget nothing warns. */
export type Budgets = Partial<Record<Metric, number | null>>;

/** The content of benchmarks/settings.json; the sizes are those by default. */
export interface BenchmarkSettings extends BenchmarkParameters {
  /** How many times the SRT is decoded and parsed. */
  parseRepeats: number;
  /** How long a whole run may take, with the build and the data. */
  timeLimitMs: Record<Target, number>;
  budgetsMs: Record<Target, Budgets>;
}

/** Ends the check: `problem` names the place in the file. */
function reject(problem: string): never {
  throw new Error(`benchmarks/settings.json: ${problem}.`);
}

/** The object at `place`, which may have only the keys of `known`. */
function objectAt(
  value: unknown,
  place: string,
  known: readonly string[],
): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return reject(`${place ? `"${place}"` : "it"} must be an object`);
  }
  // A misspelled key would silently have no effect.
  const unknown = Object.keys(value).find((key) => !known.includes(key));
  if (unknown !== undefined) {
    reject(`"${place ? `${place}.` : ""}${unknown}" is unknown`);
  }
  return value as Record<string, unknown>;
}

/** The whole number above 0 at `place`. */
function countAt(value: unknown, place: string): number {
  if (Number.isSafeInteger(value) && Number(value) > 0) return Number(value);
  return reject(`"${place}" must be a whole number above 0`);
}

/** The budgets of a target. */
function budgetsAt(value: unknown, place: string): Budgets {
  const budgets = objectAt(value, place, Object.keys(METRICS));
  for (const [metric, budget] of Object.entries(budgets)) {
    if (budget === null || (typeof budget === "number" && budget > 0)) continue;
    reject(`"${place}.${metric}" must be a number above 0 or null`);
  }
  return budgets as Budgets;
}

/** Checks what was read from benchmarks/settings.json. */
export function checkSettings(settings: unknown): BenchmarkSettings {
  const { entries, cues, parseRepeats, timeLimitMs, budgetsMs } = objectAt(
    settings,
    "",
    ["entries", "cues", "parseRepeats", "timeLimitMs", "budgetsMs"],
  );
  const limits = objectAt(timeLimitMs, "timeLimitMs", TARGETS);
  const budgets = objectAt(budgetsMs, "budgetsMs", TARGETS);
  return {
    entries: countAt(entries, "entries"),
    cues: countAt(cues, "cues"),
    parseRepeats: countAt(parseRepeats, "parseRepeats"),
    timeLimitMs: {
      linux: countAt(limits["linux"], "timeLimitMs.linux"),
      android: countAt(limits["android"], "timeLimitMs.android"),
    },
    budgetsMs: {
      linux: budgetsAt(budgets["linux"], "budgetsMs.linux"),
      android: budgetsAt(budgets["android"], "budgetsMs.android"),
    },
  };
}

/** The options of a run: its target, and sizes that replace the `defaults`. */
export function parseRunArguments(
  argv: string[],
  defaults: BenchmarkParameters,
): { target: Target; parameters: BenchmarkParameters } {
  const { values } = parseArgs({
    args: argv,
    options: {
      target: { type: "string" },
      entries: { type: "string" },
      cues: { type: "string" },
    },
  });
  const target = TARGETS.find((known) => known === values.target);
  if (!target) throw new Error(`--target must be ${TARGETS.join(" or ")}`);
  const sizes = [
    `--entries=${values.entries ?? defaults.entries}`,
    `--cues=${values.cues ?? defaults.cues}`,
  ];
  // The generator knows which sizes it can make; asked now, not after the build.
  const { entries, cues } = parseArguments(["--out=.", ...sizes]);
  return { target, parameters: { entries, cues } };
}
