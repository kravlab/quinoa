// The seam between core and the imported dictionaries, which one dedicated Worker
// imports, keeps and searches (ARCH-24, DICT-1).
import type { PickedFile } from "../file-access.ts";
import type { FormsFailureReason } from "./forms-failure.ts";

/** One imported dictionary. */
export interface StoredDictionary {
  /** The id its import was given. */
  readonly id: string;
  /** The name the dictionary gives itself. */
  readonly name: string;
  /** The `format` of the DictionaryImporter that imported it. */
  readonly format: string;
  /** What that importer kept of it besides, by the keys of the format. */
  readonly metadata: Readonly<Record<string, string>>;
  /**
   * The version of the rules that made its keys: another one than that of the app
   * means that it has to be imported again (DICT-13).
   */
  readonly keyNormalizerVersion: number;
  /**
   * Why it has no generated forms although it was imported with a Hunspell pair
   * (DICT-24, DICT-29). Absent when nothing is wrong with them.
   */
  readonly withoutForms?: FormsFailureReason;
}

/** A dictionary that was just imported. */
export interface ImportedDictionary extends StoredDictionary {
  /**
   * The ids of all other imports of the same dictionary that the store held then
   * (DICT-31), whichever tab made them: those that were imported in full and can
   * be searched. The store keeps them, so it is the caller who replaces them.
   */
  readonly otherImports: readonly string[];
  /**
   * What `withoutForms` is the reason of, with its cause, for the log (ERR-17).
   * No later visit knows it.
   */
  readonly formsFailure?: Error;
}

/** An imported dictionary whose file cannot be opened (DICT-20). */
export interface DamagedDictionary {
  /** The id its import was given. */
  readonly id: string;
  /** What went wrong, for the log. */
  readonly cause: Error;
}

/** What a store holds when it is asked, each in no order that matters. */
export interface StoredDictionaries {
  /** Every dictionary that was imported in full and can be searched. */
  readonly dictionaries: readonly StoredDictionary[];
  /**
   * Those that cannot. One of them may be the rest of an import that never ended,
   * when its file does not tell.
   */
  readonly damaged: readonly DamagedDictionary[];
}

/** The two files of a Hunspell dictionary, which make inflected forms (DICT-21). */
export interface HunspellPair {
  /** The rules. */
  readonly aff: PickedFile;
  /** The words that take them. */
  readonly dic: PickedFile;
}

/** One dictionary to import. */
export interface ImportJob {
  /** What the dictionary is kept under: an id that no import had before. */
  readonly id: string;
  /** The `format` of the DictionaryImporter that recognized the files. */
  readonly format: string;
  readonly files: readonly PickedFile[];
  /** What makes its generated forms; without it there are none. */
  readonly hunspell?: HunspellPair | undefined;
}

/** How an import is followed and cancelled. */
export interface ImportOptions {
  /** Cancels the import (ARCH-23). */
  readonly signal: AbortSignal;
  /**
   * Told how much of the import is done, from 0 to 1. The number never falls, and
   * an import that succeeds ends with a 1.
   */
  onProgress(share: number): void;
}

/**
 * What a term is to its article: the Headword, another word that the dictionary
 * names for the article, or a generated form of the Headword (DICT-22).
 */
export type TermKind = "headword" | "synonym" | "form";

/** An article that a key led to. */
export interface StoredArticle {
  /** As the dictionary writes it, not normalized. */
  readonly headword: string;
  /**
   * What the key belongs to. When it belongs to several terms of the article, the
   * Headword goes before a synonym, and that before a form.
   */
  readonly kind: TermKind;
  /** What `body` holds, in the terms of the format. */
  readonly contentType: string;
  readonly body: Uint8Array;
}

/**
 * Why a dictionary could not be searched: its file is damaged (DICT-20), it cannot
 * be read although nothing says that it is damaged, the store does not hold it, as
 * after another tab has removed or replaced it (POP-13), what searches it has
 * crashed, or the other tab of the app is gone that searched it for this one
 * (DICT-2).
 */
export type LookupFailureReason =
  "damaged" | "unreadable" | "missing" | "crashed" | "owner-lost";

/** An expected failure of a search (DICT-20), or of any call by a crash or loss. */
export class LookupFailure extends Error {
  readonly reason: LookupFailureReason;

  /** `detail` and `options.cause` only reach the log. */
  constructor(
    reason: LookupFailureReason,
    detail: string,
    options?: ErrorOptions,
  ) {
    super(`The dictionary was not searched (${reason}): ${detail}`, options);
    this.name = "LookupFailure";
    this.reason = reason;
  }
}

/** Whether a call ended because the tab is gone that did the work (DICT-2). */
export const isOwnerLost = (cause: unknown): boolean =>
  cause instanceof LookupFailure && cause.reason === "owner-lost";

/**
 * Imports dictionaries, keeps them for later visits and searches them.
 *
 * What does the work can crash at any time. Every call that waits then, and every
 * later one but `open`, rejects with a LookupFailure "crashed", whose cause tells
 * why, until `open` has succeeded again. Only a signal that has fired goes before.
 *
 * With several tabs of the app the store of one tab does the work for all of them
 * (DICT-2). A crash of it is a crash for each. When that tab closes, it is for the
 * others as after a crash, but with the reason "owner-lost", and `open` finds a new
 * one. What other tabs import or remove is told to nobody, but `list` can be asked,
 * and an import tells of those of the same dictionary.
 */
export interface DictionaryStore {
  /**
   * Gives what earlier visits and other tabs have imported.
   * To be called before anything else, and again only after a call has rejected as
   * "crashed" or "owner-lost", after `onCrash` was told, or when `open` itself has
   * rejected: it may take some seconds then until the storage is free. What the
   * crash or the loss left of an import of this tab is gone afterwards.
   * When it rejects, no dictionary is available, and nothing was taken away: a
   * later call or visit may find all of them (STORE-19).
   *
   * `onCrash` is told once, with the LookupFailure "crashed" or "owner-lost", when
   * what this opening started crashes or the tab is gone that did the work, whether
   * or not a call waits for it, and before any call rejects because of that. It is
   * not told when `open` itself rejects, nor when the store is closed.
   */
  open(onCrash?: (cause: LookupFailure) => void): Promise<StoredDictionaries>;
  /**
   * Gives what the store holds now, whichever tab has imported or removed it
   * (STORE-23), and changes nothing. An import that has not ended, of any tab, is
   * not in it. For the ids in `endedImports` it waits until the store has ended these
   * imports, successful or not: those whose end this tab knows from another way than
   * the store, as when it notices that a tab has closed before the store does. The
   * answer is final for them. Any other id is fine. Only the opening of the storage
   * finds damaged dictionaries, so that one that was damaged since then is still
   * among those that can be searched.
   * To be called at any time after `open`, also while an import runs.
   * Rejects with LookupFailure "crashed" after a crash or "owner-lost" after a loss,
   * and with another error only for a bug.
   */
  list(endedImports?: readonly string[]): Promise<StoredDictionaries>;
  /**
   * Imports one dictionary in full or not at all (DICT-8). To be called when no
   * other import of this tab runs; one of another tab ends first, without a
   * progress until then (DICT-2). `find` may be called at any time. An import is
   * cancelled when its tab closes.
   *
   * A Hunspell pair that cannot be used is no failure: the dictionary is imported
   * without generated forms, and the result says why (DICT-24, DICT-29).
   *
   * Rejects with ImportFailure when the files or the storage are the reason, with
   * `signal.reason` once the signal has fired, whatever else went wrong, with
   * LookupFailure "crashed" after a crash or "owner-lost" after a loss, and with
   * another error only for a bug.
   * Nothing is left of the import then, after a crash or a loss as soon as `open`
   * has succeeded, also when the signal fires after the last progress, as long as
   * the promise has not settled.
   */
  import(job: ImportJob, options: ImportOptions): Promise<ImportedDictionary>;
  /**
   * The articles that have a term whose primary or secondary key (DICT-11) is
   * `key`, each once, in the order in which they were imported. None when nothing
   * has the key.
   * Rejects with `signal.reason` when the signal fires or has fired (ARCH-23), with
   * LookupFailure when the dictionary cannot be read (DICT-20), with "missing" for an
   * id that the store does not hold as a dictionary that can be searched (POP-13), or
   * after a crash or a loss, and with another error only for a bug.
   */
  find(
    dictionary: string,
    by: "primary" | "secondary",
    key: string,
    signal: AbortSignal,
  ): Promise<readonly StoredArticle[]>;
  /**
   * Removes a dictionary, also a damaged one, and resolves when nothing is left
   * of it; an unknown id is fine. To be called at any time after `open`, also
   * while an import runs, which only its own signal can end: for its id nothing is
   * done.
   * Rejects with LookupFailure "crashed" after a crash or "owner-lost" after a loss,
   * and with another error when the storage does not let go of it.
   */
  remove(id: string): Promise<void>;
}
