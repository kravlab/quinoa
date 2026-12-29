import { describeDictionary } from "../dictionaries/describe-dictionary.ts";
import {
  LookupFailure,
  type StoredDictionaries,
  type StoredDictionary,
} from "../dictionaries/dictionary-store.ts";
import { createImportTurns } from "../dictionaries/import-turns.ts";
import type { FakeDictionaryFile } from "./fake-dictionary-file.ts";

/** What the FakeDictionaryStores of several tabs share (DICT-2). */
export class FakeDictionaryPool {
  /** The files of the imported dictionaries by their ids. */
  readonly files = new Map<string, FakeDictionaryFile>();
  /** The damaged ones among them. */
  readonly damaged = new Set<string>();
  /**
   * Those that were damaged already when the first tab opened the pool, which no
   * tab can search.
   */
  readonly unopened = new Set<string>();
  /** Has the imports of all tabs run one at a time. */
  readonly inTurn = createImportTurns();
  /** What ends the calls of each open tab. The first tab owns the pool. */
  #tabs: AbortController[] = [];

  /** What the dictionaries that can be searched say of themselves. */
  described(): StoredDictionary[] {
    return Array.from(this.files)
      .filter(([id]) => !this.unopened.has(id))
      .map(([id, { meta }]) => describeDictionary(id, meta));
  }

  /** What the store of each tab holds. */
  stored(): StoredDictionaries {
    return {
      dictionaries: this.described(),
      damaged: Array.from(this.unopened, (id) => ({
        id,
        cause: new Error("A fake damage."),
      })),
    };
  }

  /** Removes the dictionary with all that was told of it. */
  remove(id: string): void {
    this.files.delete(id);
    this.damaged.delete(id);
    this.unopened.delete(id);
  }

  /**
   * Counts a tab among the open ones, whose calls `end` ends, in place of what the
   * same tab has joined with `before`. The first tab opens the pool, which finds
   * the damaged dictionaries (DICT-20).
   */
  join(end: AbortController, before: AbortController): void {
    const place = this.#tabs.indexOf(before);
    if (place === -1) this.#tabs.push(end);
    else this.#tabs[place] = end;
    if (this.#tabs.length > 1) return;
    this.unopened.clear();
    for (const id of this.damaged) this.unopened.add(id);
  }

  /** Forgets that tab; without its owner the pool ends the calls of the others. */
  leave(end: AbortController): void {
    const isOwner = this.#tabs[0] === end;
    this.#tabs = this.#tabs.filter((tab) => tab !== end);
    if (isOwner) this.endAll(new LookupFailure("owner-lost", "A fake loss."));
  }

  /** Ends the calls of every open tab, which has to join again then. */
  endAll(cause: LookupFailure): void {
    for (const end of this.#tabs.splice(0)) end.abort(cause);
  }
}
