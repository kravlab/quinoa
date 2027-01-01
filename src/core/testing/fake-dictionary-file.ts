import type { DictionaryFile, Term } from "../dictionaries/dictionary-file.ts";
import {
  ImportFailure,
  type ImportedArticle,
} from "../dictionaries/dictionary-importer.ts";
import type { StoredArticle } from "../dictionaries/dictionary-store.ts";

/** An article with the terms that lead to it. */
interface Row {
  readonly article: Omit<ImportedArticle, "synonyms">;
  terms: Term[];
}

/** Stands in for the file of a dictionary in unit tests, in memory. */
export class FakeDictionaryFile implements DictionaryFile {
  /** What `setMeta` was given. */
  readonly meta = new Map<string, string>();
  /** The id of an article is its place here. */
  readonly #rows: Row[] = [];
  /**
   * The articles by the primary key of their Headword. The form-generation step asks
   * for them once for every entry, too often to look through all terms each time.
   */
  readonly #byHeadword = new Map<string, Set<number>>();
  #state: "open" | "committed" | "discarded" = "open";

  readonly #isFull: () => boolean;

  /** Takes every article and term unless `isFull` says that the storage is full. */
  constructor(isFull = () => false) {
    this.#isFull = isFull;
  }

  /** Whether it is still written to, and what became of it otherwise. */
  get state(): "open" | "committed" | "discarded" {
    return this.#state;
  }

  /** Keeps the value for `meta`. */
  setMeta(name: string, value: string): void {
    this.meta.set(name, value);
  }

  /** Keeps a copy of the article. */
  addArticle({
    headword,
    contentType,
    body,
  }: Omit<ImportedArticle, "synonyms">): number {
    if (this.#isFull()) throw new ImportFailure("storage-full", "A fake one.");
    const article = { headword, contentType, body: body.slice() };
    return this.#rows.push({ article, terms: [] }) - 1;
  }

  /** Keeps the term with its article. */
  addTerm(term: Term): void {
    if (this.#isFull()) throw new ImportFailure("storage-full", "A fake one.");
    this.#rows[term.article]!.terms.push(term);
    if (term.kind !== "headword") return;
    const articles = this.#byHeadword.get(term.keys.primary);
    if (articles) articles.add(term.article);
    else this.#byHeadword.set(term.keys.primary, new Set([term.article]));
  }

  /** Finds the articles by the Headwords that `addTerm` was given. */
  articlesOf(primaryKey: string): readonly number[] {
    // An id is a place in `#rows`, so ascending ids are the order of adding.
    return [...(this.#byHeadword.get(primaryKey) ?? [])].sort((a, b) => a - b);
  }

  /** Keeps only the terms of the other kinds. */
  removeForms(): void {
    for (const row of this.#rows) {
      row.terms = row.terms.filter(({ kind }) => kind !== "form");
    }
  }

  /** Finds articles as `DictionaryStore.find` does. */
  find(by: "primary" | "secondary", key: string): StoredArticle[] {
    return this.#rows.flatMap(({ article, terms }) => {
      // The first of several is the one that DictionaryFile keeps.
      const term = terms.find(({ keys }) => keys[by] === key);
      return term ? [{ ...article, kind: term.kind }] : [];
    });
  }

  /** Only notes that it was called. */
  commit(): void {
    this.#state = "committed";
  }

  /** Only notes that it was called. */
  discard(): void {
    this.#state = "discarded";
  }
}
