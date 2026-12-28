// What the benchmark page measures and hands to the runner (QA-19). It holds types
// only, so that code of the page can import them too.

/** What a run asks of the page. */
export interface BenchmarkRequest {
  /** The directory of the data and its `manifest.json`, relative to the page. */
  data: string;
  /** How many times the SRT is decoded and parsed. */
  parseRepeats: number;
}

/** The storage that the import took, as the browser estimates it (DICT-28). */
export interface StorageMeasurement {
  /** The size of the dictionary files and the Hunspell pair together. */
  filesBytes: number;
  /** The most that the origin stored during the import, above what it did before. */
  peakBytes: number;
  /** What it stores after the import, above what it did before. */
  keptBytes: number;
  /** The factor of `filesBytes` that the app asks to be free before an import. */
  spaceFactor: number;
}

/** Everything that was measured, with times in milliseconds and not summarized. */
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
  storage: StorageMeasurement;
}

/** What the page offers to the runner as its globals. */
export interface BenchmarkPage {
  /** Rejects when anything fails or gives a wrong result. */
  runBenchmarks(request: BenchmarkRequest): Promise<BenchmarkMeasurements>;
}
