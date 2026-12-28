// The report of a run of the benchmarks and its warnings (QA-19).
import type { BenchmarkParameters } from "./manifest.ts";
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

/** What `report.json` holds. */
export interface BenchmarkReport extends RunDescription {
  metrics: MetricReport[];
}

/** Compares the metrics of a run with the budgets of its target. */
export function makeReport(
  run: RunDescription & { metrics: Record<Metric, number> },
  budgets: Budgets,
): BenchmarkReport {
  const { metrics, ...description } = run;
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
  };
}

/** The report for people: `report.md` and the summary of the CI job. */
export function toMarkdown(report: BenchmarkReport): string {
  const { target, parameters, browser, commit, metrics } = report;
  const rows = metrics.map(({ name, result, budget, status }) => {
    const shown = status === "over" ? "**over**" : status;
    return `| ${name} | ${result.toFixed(2)} | ${budget ?? "-"} | ${shown} |`;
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
