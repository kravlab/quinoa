import { describeDictionary } from "../dictionaries/describe-dictionary.ts";
import { otherImportsOf } from "../dictionaries/dictionary-formats.ts";
import {
  LookupFailure,
  type DictionaryStore,
  type ImportedDictionary,
  type ImportJob,
  type ImportOptions,
  type StoredArticle,
  type StoredDictionaries,
} from "../dictionaries/dictionary-store.ts";
import { untilAborted } from "../until-aborted.ts";
import { eitherSignal } from "./either-signal.ts";
import { hold } from "./fake-app-storage.ts";
import { fakeImport } from "./fake-dictionary-import.ts";
import { FakeDictionaryPool } from "./fake-dictionary-pool.ts";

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
  readonly #pool: FakeDictionaryPool;
  /** Those that were damaged at the last `open` already. */
  #unopened: ReadonlySet<string> = new Set();
  /**
   * Fires when it crashes, when its tab closes, or when the tab that owns the pool
   * does; every `open` gives a new one.
   */
  #end = new AbortController();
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

  /** With the `pool` of another one it is like that of another tab (DICT-2). */
  constructor(pool = new FakeDictionaryPool()) {
    this.#pool = pool;
  }

  /** The ids of the dictionaries it holds, the damaged ones among them. */
  get ids(): readonly string[] {
    return Array.from(this.#pool.files.keys());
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
    this.#pool.damaged.add(id);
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

  /**
   * Has every call that waits, and every later one until `open`, end as crashed,
   * also those of the other tabs.
   */
  crash(): void {
    const cause = new LookupFailure("crashed", "A fake crash.");
    this.#end.abort(cause);
    this.#pool.endAll(cause);
  }

  /** Ends every call, as closing its tab does, which the other tabs notice. */
  close(): void {
    this.#end.abort(new Error("The fake store is closed."));
    this.#pool.leave(this.#end);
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
    this.#end = new AbortController();
    const { signal } = this.#end;
    // The first listener of the signal, so that it is told before a call rejects.
    signal.addEventListener(
      "abort",
      () => {
        // Closing the store is no LookupFailure.
        if (signal.reason instanceof LookupFailure) onCrash(signal.reason);
      },
      { once: true },
    );
    this.#pool.join(this.#end);
    const { damaged } = this.#pool;
    this.#unopened = new Set(damaged);
    return {
      dictionaries: this.#pool.described(),
      damaged: Array.from(damaged, (id) => ({
        id,
        cause: new Error("A fake damage."),
      })),
    };
  }

  /** Imports after every import that was asked for before, also by another tab. */
  async import(
    job: ImportJob,
    { signal, onProgress }: ImportOptions,
  ): Promise<ImportedDictionary> {
    const { signal: end } = this.#end;
    signal.throwIfAborted();
    end.throwIfAborted();
    const either = eitherSignal(signal, end);
    const { target, formsFailure } = await this.#pool
      .inTurn(() => this.#write(job, { signal: either, onProgress }), either)
      .catch((cause) => {
        // Also when something else has ended the import before.
        signal.throwIfAborted();
        throw cause;
      });
    // Both can happen between the commit and here.
    either.throwIfAborted();
    this.#pool.files.set(job.id, target);
    const imported = describeDictionary(job.id, target.meta);
    return {
      ...imported,
      otherImports: otherImportsOf(imported, this.#pool.described()),
      ...(formsFailure && { formsFailure }),
    };
  }

  /** Writes the file of a dictionary at its turn. */
  async #write(job: ImportJob, { signal, onProgress }: ImportOptions) {
    const held = this.#held;
    if (held) {
      onProgress(held.share);
      await untilAborted(held.until, signal);
    }
    if (this.#importFailure) throw this.#importFailure.cause;
    /** The number never falls, also not after the share it was held at. */
    const onHigher = (share: number) => {
      if (share > (held?.share ?? 0)) onProgress(share);
    };
    const options = { signal, onProgress: onHigher };
    return fakeImport(job, options, () => this.#full);
  }

  /** Searches one dictionary in memory. */
  async find(
    dictionary: string,
    by: "primary" | "secondary",
    key: string,
    signal: AbortSignal,
  ): Promise<readonly StoredArticle[]> {
    const { signal: end } = this.#end;
    signal.throwIfAborted();
    this.#finds.push({ dictionary, by, key });
    end.throwIfAborted();
    const found = untilAborted(this.#search(dictionary, by, key), end);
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
    const file = this.#pool.files.get(dictionary);
    if (!file || this.#unopened.has(dictionary)) {
      throw new LookupFailure(
        "missing",
        `There is no dictionary "${dictionary}".`,
      );
    }
    if (this.#pool.damaged.has(dictionary)) {
      throw new LookupFailure("damaged", "A fake damage.");
    }
    return file.find(by, key);
  }

  /** Forgets the dictionary with all that was told of it. */
  async remove(id: string): Promise<void> {
    this.#end.signal.throwIfAborted();
    if (this.#removalFailure) throw this.#removalFailure.cause;
    this.#pool.files.delete(id);
    this.#pool.damaged.delete(id);
  }
}
