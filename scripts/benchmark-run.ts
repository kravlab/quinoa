// Runs the benchmarks on one target and writes their report (QA-19). A metric over
// its budget, and an import over the space factor (DICT-28), only warn; a
// measurement that fails or gives a wrong result, and the time limit, fail the run.
import { execFile } from "node:child_process";
import {
  appendFileSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

import { build, preview } from "vite";

import { measureIn } from "./benchmark/browser.ts";
import type { BenchmarkParameters } from "./benchmark/manifest.ts";
import { metricsOf } from "./benchmark/metrics.ts";
import {
  budgetWarnings,
  makeReport,
  spaceWarnings,
  toMarkdown,
  type BenchmarkReport,
} from "./benchmark/report.ts";
import { runWithin, type OnEnd } from "./benchmark/run-within.ts";
import {
  checkSettings,
  parseRunArguments,
  type BenchmarkSettings,
  type Target,
} from "./benchmark/settings.ts";
import { buildVersion } from "./build-version.ts";

const root = join(import.meta.dirname, "..");
const configFile = join(root, "vite.benchmarks.config.ts");

/** Where the page finds the data, beside itself. */
const DATA = "data";

/**
 * Writes the data into `directory`, in a process of its own: it takes seconds in
 * which this one could not keep the time limit.
 */
async function writeData(
  directory: string,
  { entries, cues }: BenchmarkParameters,
  onEnd: OnEnd,
): Promise<void> {
  const written = promisify(execFile)(process.execPath, [
    join(root, "scripts/benchmark-data.ts"),
    `--out=${directory}`,
    `--entries=${entries}`,
    `--cues=${cues}`,
  ]);
  onEnd(async () => written.child.kill());
  await written;
}

/** Builds the page, serves it with its data and measures in the browser. */
async function measure(
  target: Target,
  parameters: BenchmarkParameters,
  { parseRepeats, budgetsMs }: BenchmarkSettings,
  onEnd: OnEnd,
): Promise<BenchmarkReport> {
  await build({ configFile, logLevel: "warn" });
  const server = await preview({ configFile, logLevel: "warn" });
  onEnd(() => server.close());
  const { build: built, preview: served, root: page } = server.config;
  await writeData(join(page, built.outDir, DATA), parameters, onEnd);
  const request = { data: DATA, parseRepeats };
  const { browser, measurements } = await measureIn(
    target,
    { port: served.port, request },
    onEnd,
  );
  return makeReport(
    {
      target,
      parameters,
      browser,
      commit: buildVersion(root),
      metrics: metricsOf(measurements),
      storage: measurements.storage,
    },
    budgetsMs[target],
  );
}

/** Writes the report into `directory`, the console and the summary of a CI job. */
function publish(report: BenchmarkReport, directory: string): void {
  const markdown = toMarkdown(report);
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    join(directory, "report.json"),
    `${JSON.stringify(report, null, 2)}\n`,
  );
  writeFileSync(join(directory, "report.md"), markdown);
  const summary = process.env["GITHUB_STEP_SUMMARY"];
  if (summary) appendFileSync(summary, markdown);
  console.log(markdown);
  const warnings = [...budgetWarnings(report), ...spaceWarnings(report)];
  for (const warning of warnings) console.log(warning);
}

/** Runs the command with the options of `argv`. */
async function run(argv: string[]): Promise<void> {
  const file = join(root, "benchmarks/settings.json");
  const settings = checkSettings(JSON.parse(readFileSync(file, "utf8")));
  const { target, parameters } = parseRunArguments(argv, settings);
  const directory = join(root, ".benchmarks/report", target);
  // So that a run that fails leaves no report of an earlier one behind.
  rmSync(directory, { recursive: true, force: true });
  const report = await runWithin(settings.timeLimitMs[target], (onEnd) =>
    measure(target, parameters, settings, onEnd),
  );
  publish(report, directory);
}

try {
  await run(process.argv.slice(2));
} catch (cause) {
  console.error(cause);
  // At once: what a time limit has cut off may still be going on.
  process.exit(1);
}
