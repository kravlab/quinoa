// What `manifest.json` of the benchmark data says. It holds types only, so that
// code of the page can import them too.

/** The sizes that a run of the generator was asked for. */
export interface BenchmarkParameters {
  /** How many entries the dictionary has. */
  entries: number;
  /** How many Cues the SRT has. */
  cues: number;
}

/** The files of one run and the words to look up in them. */
export interface BenchmarkManifest {
  parameters: BenchmarkParameters;
  /** The `bookname` of the dictionary. */
  bookname: string;
  /** The names of the StarDict files. */
  dictionaryFiles: string[];
  /** The names of the Hunspell pair. */
  hunspell: { aff: string; dic: string };
  /** The name of the SRT file. */
  srt: string;
  /** Words for the lookup measurement, 200 each or fewer of a small run. */
  samples: {
    /** Headwords, spread evenly over the dictionary. */
    headwords: string[];
    /** Forms that are no Headword or synonym, so only Hunspell finds them. */
    forms: string[];
    /** Words that no lookup finds. */
    missing: string[];
  };
}
