// The numbers that the benchmark report makes of the measurements (QA-19).
import { describe, expect, it } from "vitest";

import {
  median,
  metricsOf,
  percentile,
} from "../../scripts/benchmark/metrics.ts";

describe("median", () => {
  it.each([
    ["the middle of an odd number, in any order", [9, 1, 10], 9],
    ["the mean of the two in the middle of an even one", [10, 1, 4, 2], 3],
    ["the only number", [7], 7],
  ])("is %s", (_case, samples, expected) => {
    expect(median(samples)).toBe(expected);
  });
});

describe("percentile", () => {
  /** 1 to 20, the largest first. */
  const twenty = Array.from({ length: 20 }, (_, index) => 20 - index);

  it.each([
    ["the sample that 95 % do not exceed", twenty, 95, 19],
    ["the next sample when the share falls between two", [3, 1, 2], 95, 3],
    ["the only sample", [7], 95, 7],
  ])("is %s", (_case, samples, share, expected) => {
    expect(percentile(samples, share)).toBe(expected);
  });
});

describe("metricsOf", () => {
  const measurements = {
    import: { total: 900, articles: 600, forms: 300 },
    lookups: {
      headwords: [2, 1, 9],
      forms: [4, 3, 8],
      missing: [6, 5, 7],
    },
    parses: [30, 10, 20],
  };

  it("sums every measurement up in one number for each metric", () => {
    expect(metricsOf(measurements)).toEqual({
      import: 900,
      importArticles: 600,
      importForms: 300,
      lookupHeadwordMedian: 2,
      lookupHeadwordP95: 9,
      lookupFormMedian: 4,
      lookupFormP95: 8,
      lookupMissingMedian: 6,
      lookupMissingP95: 7,
      parse: 20,
    });
  });

  // A metric without a sample would be no number, which exceeds no budget.
  it("fails when nothing was measured for a metric", () => {
    const { lookups } = measurements;

    expect(() =>
      metricsOf({ ...measurements, lookups: { ...lookups, forms: [] } }),
    ).toThrow(
      "The metric lookupFormMedian has no measurement: the data is too small.",
    );
  });
});
