// The one writer that imports a dictionary of any format (DICT-4).
import type { PickedFile } from "../file-access.ts";
import { META, type DictionaryFile } from "./dictionary-file.ts";
import type { DictionaryFormat } from "./dictionary-formats.ts";
import {
  ImportFailure,
  type ImportedArticle,
  type ImportTools,
} from "./dictionary-importer.ts";
import { KEY_NORMALIZER_VERSION, normalizeKey } from "./key-normalizer.ts";

/**
 * The form-generation step (DICT-21): adds terms of the kind "form" to the
 * articles, wherever the forms come from (SEAM-7). Runs once, after the last
 * article. When it rejects, the whole import fails.
 */
export type AddForms = (
  target: Pick<DictionaryFile, "addTerm">,
) => Promise<void>;

/** What an import needs. */
export interface DictionaryImport {
  readonly format: DictionaryFormat;
  readonly files: readonly PickedFile[];
  /**
   * What the importer gets; the writer itself follows how far it has read, and
   * keeps the name it tells.
   */
  readonly tools: Omit<ImportTools, "onRead" | "onName">;
  /** A new file, which the writer commits or discards. */
  readonly target: DictionaryFile;
  /** Without it the dictionary gets no generated forms. */
  readonly addForms?: AddForms;
  /** Told what share of the files was read, and 1 when all is written (DICT-7). */
  onProgress(share: number): void;
}

/**
 * Imports the dictionary in `files` into `target`, and commits it. When anything
 * fails or the signal fires, it discards `target` instead and rejects: with
 * `signal.reason` once the signal has fired, and otherwise with the error that
 * ended the import, an ImportFailure unless it is a bug (DICT-8, ARCH-23). That
 * failure has the name of the dictionary, if it was read by then (ERR-16).
 *
 * The signal can still fire between the commit and the moment in which the caller
 * sees it, so a store has to look at it once more before it resolves itself.
 */
export async function importDictionary(job: DictionaryImport): Promise<void> {
  const { target, tools } = job;
  let name: string | undefined;
  try {
    await fill(job, (read) => (name = read));
    tools.signal.throwIfAborted();
    target.commit();
  } catch (error) {
    target.discard();
    // Whatever failed after the signal fired, the import was cancelled.
    if (tools.signal.aborted) throw tools.signal.reason;
    if (error instanceof ImportFailure && name !== undefined) {
      Object.assign(error, { dictionaryName: name });
    }
    throw error;
  }
}

/** Writes all of the dictionary, up to the commit. */
async function fill(
  { format, files, tools, target, addForms, onProgress }: DictionaryImport,
  onName: ImportTools["onName"],
): Promise<void> {
  const total = files.reduce((sum, { size }) => sum + size, 0);
  let read = 0;
  const dictionary = await format.open(files, {
    ...tools,
    onName,
    onRead(bytes) {
      read += bytes;
      // The 1 stays for the end, and files without content give no share at all.
      if (read < total) onProgress(read / total);
    },
  });
  target.setMeta(META.name, dictionary.name);
  target.setMeta(META.format, format.format);
  target.setMeta(META.keyNormalizerVersion, `${KEY_NORMALIZER_VERSION}`);
  for (const [key, value] of Object.entries(dictionary.metadata)) {
    target.setMeta(`${format.metadataPrefix}.${key}`, value);
  }
  for await (const batch of dictionary.articles()) {
    for (const article of batch) write(article, target);
  }
  // The importer looks at the signal only before it reads on.
  tools.signal.throwIfAborted();
  await addForms?.(target);
  onProgress(1);
}

/** Adds an article with everything that leads to it. */
function write(
  { headword, synonyms, contentType, body }: ImportedArticle,
  target: DictionaryFile,
): void {
  const article = target.addArticle({ headword, contentType, body });
  target.addTerm({ article, kind: "headword", keys: normalizeKey(headword) });
  for (const word of synonyms) {
    target.addTerm({ article, kind: "synonym", keys: normalizeKey(word) });
  }
}
