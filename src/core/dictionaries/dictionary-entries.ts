// What the dictionaries need of the App settings.
import type { DictionaryEntry } from "../records.ts";

/** What the App settings keep about each imported dictionary (STORE-2). */
export interface DictionaryEntries {
  /**
   * The entries in the order of the Tabs, as soon as it is known what is stored.
   * It never rejects: when nothing can be read, none is stored.
   */
  readonly atStart: Promise<readonly DictionaryEntry[]>;
  /**
   * Adds an enabled entry at the end for an imported dictionary that has none:
   * one just imported, or a stored one whose entry was never written.
   */
  imported(id: string): void;
  /** Keeps whether the dictionary with this entry is enabled (DICT-25). */
  setEnabled(id: string, enabled: boolean): void;
  /**
   * Gives the entries of these dictionaries this order among themselves (DICT-25);
   * every other one keeps its place.
   */
  order(ids: readonly string[]): void;
  /** Takes away the entry of a dictionary that was removed (DICT-32). */
  removed(id: string): void;
  /**
   * Makes the entry of the dictionary `older` that of `newer`, which has none and
   * replaces it (DICT-31): the place and the enablement stay.
   */
  replaced(older: string, newer: string): void;
}
