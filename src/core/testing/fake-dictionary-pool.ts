import { describeDictionary } from "../dictionaries/describe-dictionary.ts";
import {
  LookupFailure,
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
  /** Has the imports of all tabs run one at a time. */
  readonly inTurn = createImportTurns();
  /** What ends the calls of each open tab. The first tab owns the pool. */
  #tabs: AbortController[] = [];

  /** What the dictionaries that are not damaged say of themselves. */
  described(): StoredDictionary[] {
    return Array.from(this.files)
      .filter(([id]) => !this.damaged.has(id))
      .map(([id, { meta }]) => describeDictionary(id, meta));
  }

  /** Counts a tab among the open ones, whose calls `end` ends. */
  join(end: AbortController): void {
    this.#tabs.push(end);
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
