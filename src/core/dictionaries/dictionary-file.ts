// What the shared writer writes a dictionary to: the one schema of DICT-6, free of
// SQL, so that the writer is the same for every storage.
import type { ImportedArticle } from "./dictionary-importer.ts";
import type { TermKind } from "./dictionary-store.ts";
import type { LookupKeys } from "./key-normalizer.ts";

/** The names in `meta` that mean the same in a dictionary of any format. */
export const META = {
  /** The name the dictionary gives itself. */
  name: "name",
  /** The `format` of its importer. */
  format: "format",
  /** The version of the rules that made its keys (DICT-13). */
  keyNormalizerVersion: "key-normalizer-version",
  /**
   * Why it has no generated forms: a FormsFailureReason. Only a dictionary has it
   * whose form-generation step failed (DICT-24).
   */
  withoutForms: "without-forms",
} as const;

/** One word that leads to an article. */
export interface Term {
  /** What `addArticle` gave for the article. */
  readonly article: number;
  readonly kind: TermKind;
  readonly keys: LookupKeys;
}

/**
 * A new dictionary, which nobody sees until `commit`. All of it is synchronous, as
 * SQLite in the Worker is. Everything but `discard` throws an ImportFailure
 * ("storage-full") when the storage has no more room.
 */
export interface DictionaryFile {
  /** Keeps a value under a name that it does not have yet. */
  setMeta(name: string, value: string): void;
  /**
   * Adds an article and gives its id, which is greater than those before. Copies
   * the body if it keeps it in memory: it can share its buffer with others.
   */
  addArticle(article: Omit<ImportedArticle, "synonyms">): number;
  /**
   * Adds a term, unless the article has one with the same primary key: that one
   * stays, so the Headword must come before the synonyms, and these before the
   * forms.
   */
  addTerm(term: Term): void;
  /**
   * The articles whose Headword has this primary key, in the order in which they
   * were added; one that only a synonym or a form leads to is none of them.
   */
  articlesOf(primaryKey: string): readonly number[];
  /** Removes every term of the kind "form"; the articles and other terms stay. */
  removeForms(): void;
  /** Makes the dictionary complete and lasting; nothing may be added then. */
  commit(): void;
  /**
   * Removes the dictionary and all it takes up in the storage, whatever failed
   * before, `commit` among them. Must not throw: that would hide why the import
   * failed.
   */
  discard(): void;
}
