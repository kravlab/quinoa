// Measures the import of a dictionary with its form expansion (QA-19), and the
// storage that it takes (DICT-28).
import type {
  BenchmarkMeasurements,
  StorageMeasurement,
} from "../scripts/benchmark/measurements.ts";
import type {
  DictionaryStore,
  HunspellPair,
  StoredDictionary,
} from "../src/core/dictionaries/dictionary-store.ts";
import { SPACE_FACTOR } from "../src/core/dictionaries/import-space.ts";
import type { PickedFile } from "../src/core/file-access.ts";
import { createStorageQuota } from "../src/platform/browser-storage-quota.ts";
import { growthWhile } from "./storage.ts";

/**
 * The pause between two readings of the storage while the import runs: short, as
 * what the import only holds for a moment counts for the peak too.
 */
const READ_STORAGE_EVERY_MS = 50;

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
): Promise<
  BenchmarkMeasurements["import"] & {
    dictionary: StoredDictionary;
    storage: StorageMeasurement;
  }
> {
  const { aff, dic } = hunspell;
  // What the space check of the app counts, too.
  const filesBytes = sizeOf([...files, aff, dic]);
  // The progress is the share of bytes read, and the pair is read last: a higher
  // share than this comes once every article is written.
  const articlesShare = sizeOf(files) / filesBytes;
  let articlesEnd: number | undefined;
  /** The import with its times, which leave the readings of the storage out. */
  const timedImport = async () => {
    const start = performance.now();
    const dictionary = await store.import(
      { id: crypto.randomUUID(), format: "stardict", files, hunspell },
      {
        signal: new AbortController().signal,
        /** Notes the moment in which every article is written. */
        onProgress(share) {
          if (share > articlesShare) articlesEnd ??= performance.now();
        },
      },
    );
    return { dictionary, start, end: performance.now() };
  };
  const quota = createStorageQuota();
  const { result, peakBytes, keptBytes } = await growthWhile(timedImport, {
    usage: async () => (await quota.estimate()).usage,
    everyMs: READ_STORAGE_EVERY_MS,
  });
  const { dictionary, start, end } = result;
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
    storage: {
      filesBytes,
      peakBytes,
      keptBytes,
      spaceFactor: SPACE_FACTOR,
    },
  };
}
