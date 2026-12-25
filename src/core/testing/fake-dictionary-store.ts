import { META } from "../dictionaries/dictionary-file.ts";
import { dictionaryFormat } from "../dictionaries/dictionary-formats.ts";
import type {
  DictionaryStore,
  ImportJob,
  ImportOptions,
  StoredArticle,
  StoredDictionary,
} from "../dictionaries/dictionary-store.ts";
import { importDictionary } from "../dictionaries/import-dictionary.ts";
import { untilAborted } from "../until-aborted.ts";
import { hold } from "./fake-app-storage.ts";
import { FakeDictionaryFile } from "./fake-dictionary-file.ts";
import { importTools } from "./import-tools.ts";

/** What is said of the dictionary with this id and file. */
const described = (
  id: string,
  { meta }: FakeDictionaryFile,
): StoredDictionary => ({
  id,
  name: meta.get(META.name)!,
  keyNormalizerVersion: Number(meta.get(META.keyNormalizerVersion)),
});

/**
 * Stands in for the dictionary Worker in unit tests: the real importers and the
 * real writer, on files in memory. It keeps its dictionaries for as long as it
 * lives, so that apps started one after another on the same one are like visits
 * of the same user.
 */
export class FakeDictionaryStore implements DictionaryStore {
  /** The files of the imported dictionaries by their ids. */
  readonly #files = new Map<string, FakeDictionaryFile>();
  #full = false;
  #openFailure: { readonly cause: unknown } | null = null;
  #importFailure: { readonly cause: unknown } | null = null;
  /** Where imports are held, and what they wait for there. */
  #held: { readonly share: number; readonly until: Promise<void> } | null =
    null;

  /** Makes every later `open` reject with `cause`; the dictionaries stay. */
  failOpen(cause: unknown): void {
    this.#openFailure = { cause };
  }

  /** Makes every later import reject with `cause`, which stands for a bug. */
  failImports(cause: unknown): void {
    this.#importFailure = { cause };
  }

  /**
   * Holds every later import once it has told the progress `share`, until the
   * returned function lets them all go and ends the holding.
   */
  holdImports(share: number): () => void {
    const { held, letGo } = hold();
    this.#held = { share, until: held };
    return () => {
      this.#held = null;
      letGo();
    };
  }

  /** From now on no article fits, also of an import that is under way. */
  fillUp(): void {
    this.#full = true;
  }

  /** Ends every failure. */
  restore(): void {
    this.#full = false;
    this.#openFailure = null;
    this.#importFailure = null;
  }

  /** Lists what was imported, also by an app before. */
  async open(): Promise<readonly StoredDictionary[]> {
    if (this.#openFailure) throw this.#openFailure.cause;
    return Array.from(this.#files, ([id, file]) => described(id, file));
  }

  /** Imports with the fakes of what the importers need. */
  async import(
    { id, format, files }: ImportJob,
    { signal, onProgress }: ImportOptions,
  ): Promise<StoredDictionary> {
    const held = this.#held;
    if (held) {
      onProgress(held.share);
      await untilAborted(held.until, signal);
    }
    if (this.#importFailure) throw this.#importFailure.cause;
    const target = new FakeDictionaryFile(() => this.#full);
    await importDictionary({
      format: dictionaryFormat(format),
      files,
      tools: importTools({ signal }),
      target,
      onProgress(share) {
        // The number never falls, also not after the share it was held at.
        if (share > (held?.share ?? 0)) onProgress(share);
      },
    });
    // The signal can fire between the commit and here.
    signal.throwIfAborted();
    this.#files.set(id, target);
    return described(id, target);
  }

  /** Searches one dictionary in memory. */
  async find(
    dictionary: string,
    by: "primary" | "secondary",
    key: string,
  ): Promise<readonly StoredArticle[]> {
    const file = this.#files.get(dictionary);
    if (!file) throw new Error(`There is no dictionary "${dictionary}".`);
    return file.find(by, key);
  }
}
