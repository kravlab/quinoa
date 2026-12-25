// The seam between core and the imported dictionaries, which one dedicated Worker
// imports, keeps and searches (ARCH-24, DICT-1).
import type { PickedFile } from "../file-access.ts";

/** One imported dictionary. */
export interface StoredDictionary {
  /** The id its import was given. */
  readonly id: string;
  /** The name the dictionary gives itself. */
  readonly name: string;
  /**
   * The version of the rules that made its keys: another one than that of the app
   * means that it has to be imported again (DICT-13).
   */
  readonly keyNormalizerVersion: number;
}

/** One dictionary to import. */
export interface ImportJob {
  /** What the dictionary is kept under: an id that no import had before. */
  readonly id: string;
  /** The `format` of the DictionaryImporter that recognized the files. */
  readonly format: string;
  readonly files: readonly PickedFile[];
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

/** Imports dictionaries, keeps them for later visits and searches them. */
export interface DictionaryStore {
  /**
   * Gives every dictionary that was imported in full, in no order that matters.
   * To be called once, before anything else. When it rejects, no dictionary is
   * available in this visit, and nothing was taken away: a later visit may find
   * all of them (STORE-19).
   */
  open(): Promise<readonly StoredDictionary[]>;
  /**
   * Imports one dictionary in full or not at all (DICT-8). To be called when no
   * other import runs; `find` may be called at any time.
   *
   * Rejects with ImportFailure when the files or the storage are the reason, with
   * `signal.reason` once the signal has fired, whatever else went wrong, and with
   * another error only for a bug. Nothing is left of the import then, also when
   * the signal fires after the last progress, as long as the promise has not
   * settled.
   */
  import(job: ImportJob, options: ImportOptions): Promise<StoredDictionary>;
  /**
   * The articles that have a term whose primary or secondary key (DICT-11) is
   * `key`, each once, in no particular order. None when nothing has the key.
   * Rejects for an id that is no imported dictionary.
   */
  find(
    dictionary: string,
    by: "primary" | "secondary",
    key: string,
  ): Promise<readonly StoredArticle[]>;
}
