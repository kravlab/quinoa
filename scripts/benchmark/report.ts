// The report of a run of the benchmarks and its warnings (QA-19).
import type { BenchmarkParameters } from "./manifest.ts";
import type { StorageMeasurement } from "./measurements.ts";
import { METRICS, type Metric } from "./metrics.ts";
import type { Budgets, Target } from "./settings.ts";

/** What a report is about, without anything that names the machine of the run. */
interface RunDescription {
  target: Target;
  parameters: BenchmarkParameters;
  /** The product and version of the browser. */
  browser: string;
  /** The commit that was built. */
  commit: string;
}

/** One metric of a report, in milliseconds. */
interface MetricReport {
  metric: Metric;
  name: string;
  result: number;
  budget: number | null;
  status: "within" | "over" | "no budget";
}

/** The storage of the import against the factor of the space check (DICT-28). */
interface StorageReport extends StorageMeasurement {
  /** How many bytes the peak took for each byte of the files. */
  ratio: number;
  status: "within" | "over";
}

/** What `report.json` holds. */
export interface BenchmarkReport extends RunDescription {
  metrics: MetricReport[];
  storage: StorageReport;
}

/**
 * Compares the peak of the storage with what the app's space check allows.
 * Throws when the storage did not grow, as nothing was measured then.
 */
function compareStorage(storage: StorageMeasurement): StorageReport {
  const { filesBytes, peakBytes, spaceFactor } = storage;
  if (peakBytes <= 0) {
    throw new Error(
      "The storage of the import was not measured: it did not grow.",
    );
  }
  const ratio = peakBytes / filesBytes;
  const status = ratio > spaceFactor ? "over" : "within";
  return { ...storage, ratio, status };
}

/** Compares the metrics of a run with the budgets of its target. */
export function makeReport(
  run: RunDescription & {
    metrics: Record<Metric, number>;
    storage: StorageMeasurement;
  },
  budgets: Budgets,
): BenchmarkReport {
  const { metrics, storage, ...description } = run;
  /** The line of one metric. */
  const compare = (metric: Metric): MetricReport => {
    const result = metrics[metric];
    const budget = budgets[metric] ?? null;
    const status =
      budget === null ? "no budget" : result > budget ? "over" : "within";
    return { metric, name: METRICS[metric], result, budget, status };
  };
  return {
    ...description,
    metrics: (Object.keys(METRICS) as Metric[]).map(compare),
    storage: compareStorage(storage),
  };
}

/** A status as `report.md` shows it, with one over its limit in bold. */
const shownStatus = (status: MetricReport["status"]) =>
  status === "over" ? "**over**" : status;

/** The table of the storage in `report.md`. */
function storageTable(storage: StorageReport): string[] {
  const { filesBytes, peakBytes, keptBytes, ratio, spaceFactor } = storage;
  return [
    "| Storage of the import | Files, bytes | Peak growth, bytes | Kept, bytes | Peak per byte of files | Space factor | Status |",
    "| --- | ---: | ---: | ---: | ---: | ---: | --- |",
    `| Dictionary with its Hunspell pair | ${filesBytes} | ${peakBytes} | ${keptBytes} | ${ratio.toFixed(2)} | ${spaceFactor} | ${shownStatus(storage.status)} |`,
  ];
}

/** The report for people: `report.md` and the summary of the CI job. */
export function toMarkdown(report: BenchmarkReport): string {
  const { target, parameters, browser, commit, metrics, storage } = report;
  const rows = metrics.map(({ name, result, budget, status }) => {
    return `| ${name} | ${result.toFixed(2)} | ${budget ?? "-"} | ${shownStatus(status)} |`;
  });
  return [
    `## Benchmarks: ${target}`,
    "",
    `${parameters.entries} entries, ${parameters.cues} Cues, ${browser}, commit ${commit}`,
    "",
    "| Metric | Result, ms | Budget, ms | Status |",
    "| --- | ---: | ---: | --- |",
    ...rows,
    "",
    ...storageTable(storage),
    "",
  ].join("\n");
}

/** Escapes text of a workflow command: `%` first, as the rest brings new ones. */
const escapeData = (text: string) =>
  text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");

/** The same for a property, which also ends at a colon or a comma. */
const escapeProperty = (text: string) =>
  escapeData(text).replaceAll(":", "%3A").replaceAll(",", "%2C");

/** The line that GitHub Actions shows as a warning of the job. */
export function workflowWarning(title: string, message: string): string {
  return `::warning title=${escapeProperty(title)}::${escapeData(message)}`;
}

/** A warning for each metric over its budget. */
export function budgetWarnings({ target, metrics }: BenchmarkReport): string[] {
  return metrics
    .filter(({ status }) => status === "over")
    .map(({ name, result, budget }) =>
      workflowWarning(
        `Benchmark over budget (${target})`,
        `${name}: ${result.toFixed(2)} ms, budget ${budget} ms`,
      ),
    );
}

/** A warning when the app's space check would let an import run out of room. */
export function spaceWarnings({ target, storage }: BenchmarkReport): string[] {
  const { status, peakBytes, ratio, filesBytes, spaceFactor } = storage;
  if (status === "within") return [];
  return [
    workflowWarning(
      `Import over the space factor (${target})`,
      `Peak storage growth ${peakBytes} bytes is ${ratio.toFixed(2)} times the ${filesBytes} bytes of the files, space factor ${spaceFactor}`,
    ),
  ];
}
