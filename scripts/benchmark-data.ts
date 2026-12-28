// Writes the large synthetic data of the benchmarks (QA-19): a StarDict
// dictionary, a Hunspell pair for its Headwords and a long SRT. All of it is
// invented (QA-20), the same for the same parameters, and not committed.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { articleMaker } from "./benchmark/articles.ts";
import { AFF, dic, entryFlags, inflections } from "./benchmark/hunspell.ts";
import type {
  BenchmarkManifest,
  BenchmarkParameters,
} from "./benchmark/manifest.ts";
import { formSample, spread } from "./benchmark/samples.ts";
import { srtText } from "./benchmark/srt.ts";
import { seeded, words } from "./benchmark/words.ts";
import { dictionaryFiles } from "./stardict/format.ts";

export type { BenchmarkManifest, BenchmarkParameters };

/** The base name of every generated file. */
const NAME = "benchmark";

/** Every tenth entry has a synonym. */
const SYNONYM_EVERY = 10;

/** The files of the data by their names, and the manifest that describes them. */
export function benchmarkFiles(parameters: BenchmarkParameters): {
  files: Map<string, Buffer>;
  manifest: BenchmarkManifest;
} {
  const { entries } = parameters;
  // One draw for both, so that no synonym is a Headword too.
  const drawn = words(seeded(1), entries + Math.floor(entries / SYNONYM_EVERY));
  const headwords = drawn.slice(0, entries).sort();
  const synonyms = drawn.slice(entries);
  const article = articleMaker(seeded(2), headwords);
  const bookname = "Quinoa benchmark";
  const files = dictionaryFiles({
    name: NAME,
    bookname,
    version: "2.4.2",
    types: "h",
    offsetBits: 32,
    compressed: true,
    entries: headwords.map((headword, index) => ({
      headword,
      synonyms:
        index % SYNONYM_EVERY === SYNONYM_EVERY - 1
          ? [synonyms[Math.floor(index / SYNONYM_EVERY)]!]
          : [],
      fields: [{ type: "h", text: article(headword) }],
    })),
  });
  const flags = seeded(3);
  const inflected = headwords.map((headword) => ({
    headword,
    flags: entryFlags(flags),
  }));
  const hunspell = { aff: `${NAME}.aff`, dic: `${NAME}.dic` };
  // The dictionary's words as a viewer meets them: as written and inflected.
  const spoken = inflected.flatMap(({ headword, flags }) => [
    headword,
    ...inflections(headword, flags),
  ]);
  const srt = `${NAME}.srt`;
  const manifest: BenchmarkManifest = {
    parameters,
    bookname,
    dictionaryFiles: [...files.keys()],
    hunspell,
    srt,
    samples: {
      headwords: spread(headwords),
      forms: formSample(inflected, new Set(drawn)),
      // No syllable, suffix or prefix has a "q".
      missing: spread(headwords).map((headword) => `qu${headword}`),
    },
  };
  files.set(hunspell.aff, Buffer.from(AFF));
  files.set(hunspell.dic, Buffer.from(dic(inflected)));
  files.set(srt, Buffer.from(srtText(seeded(4), spoken, parameters.cues)));
  return { files, manifest };
}

/**
 * The most entries: the `.dict` of about 224,000 would be more than `dictzip`
 * of scripts/stardict can pack.
 */
const MAX_ENTRIES = 200_000;

/** The whole number above zero that the option `name` gives. */
function count(name: string, value: string | undefined): number {
  if (value === undefined) throw new Error(`--${name} is missing`);
  if (!/^[1-9]\d*$/.test(value)) {
    throw new Error(`--${name} must be a whole number above 0, not "${value}"`);
  }
  return Number(value);
}

/** The arguments of a run: the directory to write into and the sizes. */
export function parseArguments(
  argv: string[],
): BenchmarkParameters & { out: string } {
  const { values } = parseArgs({
    args: argv,
    options: {
      out: { type: "string" },
      entries: { type: "string" },
      cues: { type: "string" },
    },
  });
  if (!values.out) throw new Error("--out is missing");
  const entries = count("entries", values.entries);
  if (entries > MAX_ENTRIES) {
    throw new Error(`--entries must be at most ${MAX_ENTRIES}`);
  }
  return { out: values.out, entries, cues: count("cues", values.cues) };
}

/** Writes the data and its `manifest.json` into `directory`. */
function writeBenchmarkData(
  directory: string,
  parameters: BenchmarkParameters,
): void {
  const { files, manifest } = benchmarkFiles(parameters);
  mkdirSync(directory, { recursive: true });
  for (const [name, bytes] of files) {
    writeFileSync(join(directory, name), bytes);
  }
  writeFileSync(
    join(directory, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
}

// Only a direct run writes; an import, as by the test, must not.
if (import.meta.main) {
  const { out, ...parameters } = parseArguments(process.argv.slice(2));
  writeBenchmarkData(out, parameters);
}
