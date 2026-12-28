// The metrics of the benchmarks, which the measurements of the page are summed up
// to and which the budgets are for (QA-19).
import type { BenchmarkMeasurements } from "./measurements.ts";

/** The middle of the samples, or the mean of the two in the middle. */
export function median(samples: readonly number[]): number {
  const sorted = samples.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]!
    : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** The smallest sample that `share` percent of the samples do not exceed. */
export function percentile(samples: readonly number[], share: number): number {
  const sorted = samples.toSorted((a, b) => a - b);
  return sorted[Math.ceil((sorted.length * share) / 100) - 1]!;
}

/** Every metric with its name in the report, in the order of the report. */
export const METRICS = {
  import: "Dictionary import, total",
  importArticles: "Dictionary import, articles",
  importForms: "Dictionary import, form expansion",
  lookupHeadwordMedian: "Lookup of a Headword, median",
  lookupHeadwordP95: "Lookup of a Headword, 95th percentile",
  lookupFormMedian: "Lookup of an inflected form, median",
  lookupFormP95: "Lookup of an inflected form, 95th percentile",
  lookupMissingMedian: "Lookup of a missing Word, median",
  lookupMissingP95: "Lookup of a missing Word, 95th percentile",
  parse: "Decoding and parsing of the SRT, median",
} as const;

export type Metric = keyof typeof METRICS;

/** The metrics of a run, in milliseconds. Throws when one was not measured. */
export function metricsOf({
  import: { total, articles, forms },
  lookups,
  parses,
}: Omit<BenchmarkMeasurements, "storage">): Record<Metric, number> {
  const metrics = {
    import: total,
    importArticles: articles,
    importForms: forms,
    lookupHeadwordMedian: median(lookups.headwords),
    lookupHeadwordP95: percentile(lookups.headwords, 95),
    lookupFormMedian: median(lookups.forms),
    lookupFormP95: percentile(lookups.forms, 95),
    lookupMissingMedian: median(lookups.missing),
    lookupMissingP95: percentile(lookups.missing, 95),
    parse: median(parses),
  };
  for (const [metric, value] of Object.entries(metrics)) {
    if (Number.isFinite(value)) continue;
    throw new Error(
      `The metric ${metric} has no measurement: the data is too small.`,
    );
  }
  return metrics;
}
