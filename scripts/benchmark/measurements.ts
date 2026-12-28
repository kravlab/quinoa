// What the benchmark page measures and hands to the runner (QA-19). It holds types
// only, so that code of the page can import them too.

/** What a run asks of the page. */
export interface BenchmarkRequest {
  /** The directory of the data and its `manifest.json`, relative to the page. */
  data: string;
  /** How many times the SRT is decoded and parsed. */
  parseRepeats: number;
}

/** Everything that was measured, in milliseconds and not summarized. */
export interface BenchmarkMeasurements {
  /** The import, up to the moment in which the dictionary can be searched. */
  import: {
    total: number;
    /** Until all articles are written, which is before the Hunspell pair is read. */
    articles: number;
    /** The rest: the form expansion and the commit. */
    forms: number;
  };
  /** Each lookup of a Word, by the kind of the sample. */
  lookups: {
    headwords: number[];
    forms: number[];
    missing: number[];
  };
  /** Each decoding and parsing of the SRT. */
  parses: number[];
}

/** What the page offers to the runner as its globals. */
export interface BenchmarkPage {
  /** Rejects when anything fails or gives a wrong result. */
  runBenchmarks(request: BenchmarkRequest): Promise<BenchmarkMeasurements>;
}
