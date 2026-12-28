// Measures the import of a dictionary with its form expansion (QA-19).
import type { BenchmarkMeasurements } from "../scripts/benchmark/measurements.ts";
import type {
  DictionaryStore,
  HunspellPair,
  StoredDictionary,
} from "../src/core/dictionaries/dictionary-store.ts";
import type { PickedFile } from "../src/core/file-access.ts";

/** The dictionary to import. */
interface Import {
  files: readonly PickedFile[];
  hunspell: HunspellPair;
  /** The name that it gives itself. */
  name: string;
}

/** The size of all `files` together. */
const sizeOf = (files: readonly PickedFile[]) =>
  files.reduce((sum, { size }) => sum + size, 0);

/**
 * Imports the dictionary into `store`, which keeps it. Rejects also when it was
 * imported without its forms.
 */
export async function measureImport(
  store: DictionaryStore,
  { files, hunspell, name }: Import,
): Promise<BenchmarkMeasurements["import"] & { dictionary: StoredDictionary }> {
  const { aff, dic } = hunspell;
  // The progress is the share of bytes read, and the pair is read last: a higher
  // share than this comes once every article is written.
  const articlesShare = sizeOf(files) / sizeOf([...files, aff, dic]);
  let articlesEnd: number | undefined;
  const start = performance.now();
  const dictionary = await store.import(
    { id: crypto.randomUUID(), format: "stardict", files, hunspell },
    {
      signal: new AbortController().signal,
      onProgress(share) {
        if (share > articlesShare) articlesEnd ??= performance.now();
      },
    },
  );
  const end = performance.now();
  if (dictionary.formsFailure) throw dictionary.formsFailure;
  if (dictionary.name !== name) {
    throw new Error(`Imported "${dictionary.name}" instead of "${name}".`);
  }
  if (articlesEnd === undefined) {
    throw new Error("The import told no progress of the Hunspell pair.");
  }
  return {
    dictionary,
    total: end - start,
    articles: articlesEnd - start,
    forms: end - articlesEnd,
  };
}
