// The report of the benchmarks and the warnings of exceeded budgets (QA-19).
import { describe, expect, it } from "vitest";

import {
  budgetWarnings,
  makeReport,
  spaceWarnings,
  toMarkdown,
  workflowWarning,
} from "../../scripts/benchmark/report.ts";

/** A run with a different result for each metric. */
const run = {
  target: "linux",
  parameters: { entries: 1000, cues: 50 },
  browser: "Chrome/1.2.3.4",
  commit: "0123abc",
  metrics: {
    import: 1234.5,
    importArticles: 1000,
    importForms: 234.5,
    lookupHeadwordMedian: 0.4,
    lookupHeadwordP95: 0.9,
    lookupFormMedian: 0.5,
    lookupFormP95: 1.126,
    lookupMissingMedian: 0.3,
    lookupMissingP95: 0.8,
    parse: 12,
  },
  storage: {
    filesBytes: 1000,
    peakBytes: 2500,
    keptBytes: 2000,
    spaceFactor: 4,
  },
} as const;

describe("makeReport", () => {
  it("compares each metric with its budget", () => {
    const budgets = { import: 1234.4, importArticles: 1000, parse: null };

    const { metrics, ...about } = makeReport(run, budgets);

    expect(about).toEqual({
      target: "linux",
      parameters: { entries: 1000, cues: 50 },
      browser: "Chrome/1.2.3.4",
      commit: "0123abc",
      storage: { ...run.storage, ratio: 2.5, status: "within" },
    });
    expect(metrics).toHaveLength(10);
    expect(metrics).toEqual(
      expect.arrayContaining([
        {
          metric: "import",
          name: "Dictionary import, total",
          result: 1234.5,
          budget: 1234.4,
          status: "over",
        },
        // Just as much as the budget is still within it.
        expect.objectContaining({ metric: "importArticles", status: "within" }),
        expect.objectContaining({
          metric: "parse",
          budget: null,
          status: "no budget",
        }),
        expect.objectContaining({
          metric: "importForms",
          budget: null,
          status: "no budget",
        }),
      ]),
    );
  });
});

describe("makeReport on the storage", () => {
  it.each([
    ["within the factor when the peak is just as much", 4000, 4, "within"],
    ["over the factor when the peak is more", 4001, 4.001, "over"],
  ])("is %s", (_case, peakBytes, ratio, status) => {
    const storage = { ...run.storage, peakBytes };

    expect(makeReport({ ...run, storage }, {}).storage).toMatchObject({
      ratio,
      status,
    });
  });

  // An import stores its dictionary: without growth the browser told nothing.
  it("fails when the storage did not grow", () => {
    const storage = { ...run.storage, peakBytes: 0 };

    expect(() => makeReport({ ...run, storage }, {})).toThrow(
      "The storage of the import was not measured: it did not grow.",
    );
  });
});

describe("toMarkdown", () => {
  it("shows the run and a table of the metrics", () => {
    const budgets = { import: 1000, parse: 12.5 };

    expect(toMarkdown(makeReport(run, budgets))).toBe(`## Benchmarks: linux

1000 entries, 50 Cues, Chrome/1.2.3.4, commit 0123abc

| Metric | Result, ms | Budget, ms | Status |
| --- | ---: | ---: | --- |
| Dictionary import, total | 1234.50 | 1000 | **over** |
| Dictionary import, articles | 1000.00 | - | no budget |
| Dictionary import, form expansion | 234.50 | - | no budget |
| Lookup of a Headword, median | 0.40 | - | no budget |
| Lookup of a Headword, 95th percentile | 0.90 | - | no budget |
| Lookup of an inflected form, median | 0.50 | - | no budget |
| Lookup of an inflected form, 95th percentile | 1.13 | - | no budget |
| Lookup of a missing Word, median | 0.30 | - | no budget |
| Lookup of a missing Word, 95th percentile | 0.80 | - | no budget |
| Decoding and parsing of the SRT, median | 12.00 | 12.5 | within |

| Storage of the import | Files, bytes | Peak growth, bytes | Kept, bytes | Peak per byte of files | Space factor | Status |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Dictionary with its Hunspell pair | 1000 | 2500 | 2000 | 2.50 | 4 | within |
`);
  });
});

describe("toMarkdown of a storage over the factor", () => {
  it("marks the status", () => {
    const storage = { ...run.storage, peakBytes: 4500 };

    expect(toMarkdown(makeReport({ ...run, storage }, {}))).toContain(
      "| 1000 | 4500 | 2000 | 4.50 | 4 | **over** |",
    );
  });
});

describe("workflowWarning", () => {
  it("escapes what a workflow command would read as its own syntax", () => {
    expect(workflowWarning("50%: a,b\r\n", "50%: a,b\r\nc")).toBe(
      "::warning title=50%25%3A a%2Cb%0D%0A::50%25: a,b%0D%0Ac",
    );
  });
});

describe("budgetWarnings", () => {
  it("has a line for each metric over its budget, and for no other", () => {
    const budgets = { import: 1000, importArticles: 1000, lookupFormP95: 1 };

    expect(budgetWarnings(makeReport(run, budgets))).toEqual([
      "::warning title=Benchmark over budget (linux)::Dictionary import, total: 1234.50 ms, budget 1000 ms",
      "::warning title=Benchmark over budget (linux)::Lookup of an inflected form, 95th percentile: 1.13 ms, budget 1 ms",
    ]);
  });
});

describe("spaceWarnings", () => {
  it("warns when the peak took more than the space factor", () => {
    const storage = { ...run.storage, peakBytes: 4500 };

    expect(spaceWarnings(makeReport({ ...run, storage }, {}))).toEqual([
      "::warning title=Import over the space factor (linux)::Peak storage growth 4500 bytes is 4.50 times the 1000 bytes of the files, space factor 4",
    ]);
  });

  it("has no line within the factor", () => {
    expect(spaceWarnings(makeReport(run, {}))).toEqual([]);
  });
});
