// Measures what a click on a Word costs until its articles are there (QA-19).
import type { BenchmarkManifest } from "../scripts/benchmark/manifest.ts";
import type { BenchmarkMeasurements } from "../scripts/benchmark/measurements.ts";
import { createDictionarySources } from "../src/core/dictionaries/dictionary-sources.ts";
import type {
  DictionaryStore,
  StoredDictionary,
} from "../src/core/dictionaries/dictionary-store.ts";
import { createValue, read } from "../src/core/observable.ts";
import type { TranslationSource } from "../src/core/translation/translation-source.ts";
import { createTextDecoding } from "../src/platform/text-decoding.ts";

/** The Translation source of the dictionary, as the app makes it. */
function sourceOf(
  store: DictionaryStore,
  dictionary: StoredDictionary,
): TranslationSource {
  const { sources } = createDictionarySources({
    dictionaries: createValue({
      dictionaries: [dictionary],
      changedElsewhere: false,
    }),
    store,
    textDecoding: createTextDecoding(),
    // The lookup itself fails then too, which ends the measurement.
    onDamaged: () => {},
  });
  const [source] = read(sources);
  if (!source) throw new Error("The dictionary is no Translation source.");
  return source;
}

/**
 * Looks each of `words` up, one after another. Rejects when a result is not of the
 * `expected` kind, so that a wrong one never looks like a fast one.
 */
async function measureWords(
  source: TranslationSource,
  words: readonly string[],
  expected: "found" | "not-found",
): Promise<number[]> {
  const { signal } = new AbortController();
  const times: number[] = [];
  for (const text of words) {
    const request = { kind: "word", text, context: text } as const;
    const start = performance.now();
    const { kind } = await source.lookUp(request, signal);
    times.push(performance.now() - start);
    if (kind !== expected) {
      throw new Error(`"${text}" must be ${expected}, but the lookup: ${kind}`);
    }
  }
  return times;
}

/** Measures the lookup of every sample in `dictionary`, which `store` holds. */
export async function measureLookups(
  store: DictionaryStore,
  dictionary: StoredDictionary,
  { headwords, forms, missing }: BenchmarkManifest["samples"],
): Promise<BenchmarkMeasurements["lookups"]> {
  const source = sourceOf(store, dictionary);
  return {
    headwords: await measureWords(source, headwords, "found"),
    forms: await measureWords(source, forms, "found"),
    missing: await measureWords(source, missing, "not-found"),
  };
}
