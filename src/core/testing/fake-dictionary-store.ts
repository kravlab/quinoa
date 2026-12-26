import { describeDictionary } from "../dictionaries/describe-dictionary.ts";
import { dictionaryFormat } from "../dictionaries/dictionary-formats.ts";
import {
  LookupFailure,
  type DictionaryStore,
  type ImportedDictionary,
  type ImportJob,
  type ImportOptions,
  type StoredArticle,
  type StoredDictionaries,
} from "../dictionaries/dictionary-store.ts";
import { hunspellForms } from "../dictionaries/hunspell/hunspell-forms.ts";
import { importDictionary } from "../dictionaries/import-dictionary.ts";
import { untilAborted } from "../until-aborted.ts";
import { hold } from "./fake-app-storage.ts";
import { FakeDictionaryFile } from "./fake-dictionary-file.ts";
import { fakeDecoderFor } from "./fake-text-decoding.ts";
import { importTools } from "./import-tools.ts";

/** What a call of `find` asked for. */
export interface AskedFind {
  readonly dictionary: string;
  readonly by: "primary" | "secondary";
  readonly key: string;
}

/**
 * Stands in for the dictionary Worker in unit tests: the real importers and the
 * real writer, on files in memory. It keeps its dictionaries for as long as it
 * lives, so that apps started one after another on the same one are like visits
 * of the same user.
 */
export class FakeDictionaryStore implements DictionaryStore {
  /** The files of the imported dictionaries by their ids. */
  readonly #files = new Map<string, FakeDictionaryFile>();
  /** The damaged ones among them. */
  readonly #damaged = new Set<string>();
  /** Those that were damaged at the last `open` already. */
  #unopened: ReadonlySet<string> = new Set();
  /** Fires when it crashes; every `open` gives a new one. */
  #crash = new AbortController();
  #full = false;
  #openFailure: { readonly cause: unknown } | null = null;
  #importFailure: { readonly cause: unknown } | null = null;
  #findFailure: { readonly cause: unknown } | null = null;
  #removalFailure: { readonly cause: unknown } | null = null;
  #opens = 0;
  readonly #finds: AskedFind[] = [];
  /** What openings wait for before they end. */
  #heldOpen: Promise<void> | null = null;
  /** Where imports are held, and what they wait for there. */
  #held: { readonly share: number; readonly until: Promise<void> } | null =
    null;
  /** What searches wait for before they begin. */
  #heldFinds: Promise<void> | null = null;
  /** The ids of the dictionaries whose searches crash it. */
  #crashing: ReadonlySet<string> = new Set();

  /** The ids of the dictionaries it holds, the damaged ones among them. */
  get ids(): readonly string[] {
    return Array.from(this.#files.keys());
  }

  /** How often `open` was called, also when it rejected. */
  get opens(): number {
    return this.#opens;
  }

  /** The searches it was asked for, oldest first, also those that rejected. */
  get finds(): readonly AskedFind[] {
    return this.#finds;
  }

  /** Damages the file of this dictionary for good (DICT-20). */
  damage(id: string): void {
    this.#damaged.add(id);
  }

  /** Has every later search in one of these dictionaries crash it as it runs. */
  crashAt(...ids: string[]): void {
    this.#crashing = new Set(ids);
  }

  /** Makes every later `open` reject with `cause`; the dictionaries stay. */
  failOpen(cause: unknown): void {
    this.#openFailure = { cause };
  }

  /** Makes every later import reject with `cause`, which stands for a bug. */
  failImports(cause: unknown): void {
    this.#importFailure = { cause };
  }

  /** Makes every later search reject with `cause`. */
  failFinds(cause: unknown): void {
    this.#findFailure = { cause };
  }

  /** Makes every later removal reject with `cause` and remove nothing. */
  failRemovals(cause: unknown): void {
    this.#removalFailure = { cause };
  }

  /**
   * Holds every later `open`, also one that is to fail, until the returned function
   * lets them all go and ends the holding.
   */
  holdOpen(): () => void {
    const { held, letGo } = hold();
    this.#heldOpen = held;
    return () => {
      this.#heldOpen = null;
      letGo();
    };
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

  /**
   * Holds every later search until the returned function lets them all go and ends
   * the holding.
   */
  holdFinds(): () => void {
    const { held, letGo } = hold();
    this.#heldFinds = held;
    return () => {
      this.#heldFinds = null;
      letGo();
    };
  }

  /** Has every call that waits, and every later one until `open`, end as crashed. */
  crash(): void {
    this.#crash.abort(new LookupFailure("crashed", "A fake crash."));
  }

  /** From now on no article fits, also of an import that is under way. */
  fillUp(): void {
    this.#full = true;
  }

  /** Ends every failure, but neither a damage nor a crash. */
  restore(): void {
    this.#full = false;
    this.#openFailure = null;
    this.#importFailure = null;
    this.#findFailure = null;
    this.#removalFailure = null;
  }

  /** Lists what was imported, also by an app before. */
  async open(
    onCrash: (cause: LookupFailure) => void = () => {},
  ): Promise<StoredDictionaries> {
    this.#opens += 1;
    if (this.#heldOpen) await this.#heldOpen;
    if (this.#openFailure) throw this.#openFailure.cause;
    this.#crash = new AbortController();
    const { signal } = this.#crash;
    // The first listener of the signal, so that it is told before a call rejects.
    // Only `crash` fires it.
    signal.addEventListener(
      "abort",
      () => onCrash(signal.reason as LookupFailure),
      { once: true },
    );
    this.#unopened = new Set(this.#damaged);
    return {
      dictionaries: Array.from(this.#files)
        .filter(([id]) => !this.#damaged.has(id))
        .map(([id, { meta }]) => describeDictionary(id, meta)),
      damaged: Array.from(this.#damaged, (id) => ({
        id,
        cause: new Error("A fake damage."),
      })),
    };
  }

  /** Imports with the fakes of what the importers need. */
  async import(
    { id, format, files, hunspell }: ImportJob,
    { signal, onProgress }: ImportOptions,
  ): Promise<ImportedDictionary> {
    const { signal: crash } = this.#crash;
    signal.throwIfAborted();
    crash.throwIfAborted();
    const held = this.#held;
    if (held) {
      onProgress(held.share);
      await untilAborted(untilAborted(held.until, crash), signal);
    }
    if (this.#importFailure) throw this.#importFailure.cause;
    const target = new FakeDictionaryFile(() => this.#full);
    const formsFailure = await importDictionary({
      format: dictionaryFormat(format),
      files,
      tools: importTools({ signal }),
      target,
      forms: hunspell && hunspellForms(hunspell, fakeDecoderFor),
      onProgress(share) {
        // The number never falls, also not after the share it was held at.
        if (share > (held?.share ?? 0)) onProgress(share);
      },
    });
    // Both can happen between the commit and here.
    signal.throwIfAborted();
    crash.throwIfAborted();
    this.#files.set(id, target);
    return {
      ...describeDictionary(id, target.meta),
      ...(formsFailure && { formsFailure }),
    };
  }

  /** Searches one dictionary in memory. */
  async find(
    dictionary: string,
    by: "primary" | "secondary",
    key: string,
    signal: AbortSignal,
  ): Promise<readonly StoredArticle[]> {
    const { signal: crash } = this.#crash;
    signal.throwIfAborted();
    this.#finds.push({ dictionary, by, key });
    crash.throwIfAborted();
    const found = untilAborted(this.#search(dictionary, by, key), crash);
    // After every call made now, so that the crash ends those as well.
    if (this.#crashing.has(dictionary)) {
      void Promise.resolve().then(() => this.crash());
    }
    return untilAborted(found, signal);
  }

  /** Searches as `find` does, whatever cancels it meanwhile. */
  async #search(
    dictionary: string,
    by: "primary" | "secondary",
    key: string,
  ): Promise<readonly StoredArticle[]> {
    await this.#heldFinds;
    if (this.#findFailure) throw this.#findFailure.cause;
    const file = this.#files.get(dictionary);
    if (!file || this.#unopened.has(dictionary)) {
      throw new Error(`There is no dictionary "${dictionary}".`);
    }
    if (this.#damaged.has(dictionary)) {
      throw new LookupFailure("damaged", "A fake damage.");
    }
    return file.find(by, key);
  }

  /** Forgets the dictionary with all that was told of it. */
  async remove(id: string): Promise<void> {
    this.#crash.signal.throwIfAborted();
    if (this.#removalFailure) throw this.#removalFailure.cause;
    this.#files.delete(id);
    this.#damaged.delete(id);
  }
}
