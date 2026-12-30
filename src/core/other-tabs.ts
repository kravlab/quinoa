// The seam of ARCH-25: the other Browser tabs with the app. It tells them that the
// Dictionary list has changed (STORE-23) and which imports wait or run (DICT-33).

/** An import that waits or runs, as every other tab lists it (DICT-33). */
export interface SharedImport {
  /** The id of the dictionary that it makes. */
  readonly id: string;
  readonly name: string;
  /** The share that is done, from 0 to 1. */
  readonly progress: number;
}

/** What one tab tells or asks the others. */
export type TabMessage =
  /** The Dictionary list or what is in the pool has changed: read it again (STORE-23). */
  | { readonly type: "dictionaries-changed" }
  /** All imports of the sender that wait or run now, in their order; empty when none is left. */
  | { readonly type: "imports"; readonly imports: readonly SharedImport[] }
  /** Whoever imports is to send its imports, as the sender has just opened. */
  | { readonly type: "imports-wanted" }
  /** Whoever imports the dictionary with this id is to cancel that. */
  | { readonly type: "cancel-import"; readonly dictionary: string };

/** What a tab hears of the others. */
export interface OtherTabsListener {
  /**
   * Another tab has sent `message`. `from` is the same for every message of one tab,
   * and no other tab has it.
   */
  message(message: TabMessage, from: string): void;
  /**
   * The tab whose messages came as `from` has closed; none of them comes after this.
   * Nothing tells of a tab that closes without a message to this one.
   */
  closed(from: string): void;
}

/**
 * The other open tabs with the app. The messages of one tab arrive in the order in
 * which it sent them, but the browser can deliver them late to a tab that it has
 * frozen.
 */
export interface OtherTabs {
  /** Sends to every other open tab; one that opens later does not get it. */
  send(message: TabMessage): void;
  /**
   * Listens from now on, for as long as the page lives; to be called once, before the
   * first `send`.
   */
  listen(listener: OtherTabsListener): void;
}
