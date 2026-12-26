// The DictionaryFile that imports write to: a new SQLite file of the pool
// (DICT-6, DICT-7).
import type { Database, PreparedStatement } from "@sqlite.org/sqlite-wasm";
import type {
  DictionaryFile,
  Term,
} from "../../core/dictionaries/dictionary-file.ts";
import {
  ImportFailure,
  type ImportedArticle,
} from "../../core/dictionaries/dictionary-importer.ts";
import type { DictionaryPool } from "./dictionary-pool.ts";
import {
  INDEXES,
  KINDS,
  DICTIONARY_FILE_VERSION,
  TABLES,
} from "./sqlite-dictionary.ts";
import { isStorageFull, type SqliteLog } from "./sqlite-log.ts";

/**
 * What to throw for an error of writing: an ImportFailure when the storage is
 * full, and otherwise the error itself, with what SQLite logged as its cause.
 */
export function writeFailure(thrown: unknown, log: SqliteLog): unknown {
  const cause = log.explain(thrown);
  return isStorageFull(cause)
    ? new ImportFailure("storage-full", "SQLite could not write.", { cause })
    : cause;
}

/** Writes one dictionary in one transaction, and its mark in another. */
export class SqliteDictionaryFile implements DictionaryFile {
  readonly #pool: DictionaryPool;
  readonly #id: string;
  readonly #log: SqliteLog;
  readonly #db: Database;
  /** Prepared once for all the rows of a table. */
  readonly #insertMeta: PreparedStatement;
  readonly #insertArticle: PreparedStatement;
  readonly #insertTerm: PreparedStatement;
  readonly #selectArticles: PreparedStatement;
  #articles = 0;

  /**
   * Makes the file for a new id in the pool, which must have room for it. When
   * that fails, it leaves none and throws as the methods do.
   */
  constructor(pool: DictionaryPool, id: string, log: SqliteLog) {
    this.#pool = pool;
    this.#id = id;
    this.#log = log;
    try {
      this.#db = pool.connect(id);
      // A file that is thrown away when anything fails needs no journal, and need
      // not be safe on the disk at any moment before the end.
      this.#db.exec("PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF");
      this.#db.exec("BEGIN");
      this.#db.exec(TABLES);
      this.#insertMeta = this.#db.prepare("INSERT INTO meta VALUES (?, ?)");
      this.#insertArticle = this.#db.prepare(
        "INSERT INTO article VALUES (?, ?, ?, ?)",
      );
      this.#insertTerm = this.#db.prepare(
        "INSERT OR IGNORE INTO term VALUES (?, ?, ?, ?)",
      );
      this.#selectArticles = this.#db.prepare(
        `SELECT article_id FROM term
          WHERE key = ? AND kind = ${KINDS.indexOf("headword")}
          ORDER BY article_id`,
      );
    } catch (cause) {
      const failure = writeFailure(cause, log);
      this.discard();
      throw failure;
    }
  }

  /** Writes a row of `meta`. */
  setMeta(name: string, value: string): void {
    this.#run(() => this.#insertMeta.bind([name, value]).stepReset());
  }

  /** Writes a row of `article`; the ids count from 1. */
  addArticle({
    headword,
    contentType,
    body,
  }: Omit<ImportedArticle, "synonyms">): number {
    this.#articles += 1;
    const row = [this.#articles, headword, contentType, body];
    this.#run(() => this.#insertArticle.bind(row).stepReset());
    return this.#articles;
  }

  /** Writes a row of `term`, unless there is one with its key and article. */
  addTerm({ article, kind, keys }: Term): void {
    const row = [keys.primary, article, keys.secondary, KINDS.indexOf(kind)];
    this.#run(() => this.#insertTerm.bind(row).stepReset());
  }

  /** Searches `term` by its primary key, which starts with the key. */
  articlesOf(primaryKey: string): number[] {
    return this.#run(() => {
      const articles: number[] = [];
      this.#selectArticles.bind([primaryKey]);
      while (this.#selectArticles.step()) {
        articles.push(this.#selectArticles.getInt(0)!);
      }
      this.#selectArticles.reset();
      return articles;
    });
  }

  /** Deletes the rows: without a journal nothing can be rolled back. */
  removeForms(): void {
    this.#run(() => {
      this.#db.exec(`DELETE FROM term WHERE kind = ${KINDS.indexOf("form")}`);
    });
  }

  /**
   * Builds the index, commits, marks the file as complete and closes it. The mark
   * has a transaction of its own: a COMMIT writes page 1, which holds the mark,
   * before the other pages, and may be interrupted between them (DICT-7).
   */
  commit(): void {
    this.#run(() => {
      this.#insertMeta.finalize();
      this.#insertArticle.finalize();
      this.#insertTerm.finalize();
      this.#selectArticles.finalize();
      this.#db.exec(INDEXES);
      this.#db.exec("COMMIT");
      this.#db.exec(`PRAGMA user_version = ${DICTIONARY_FILE_VERSION}`);
      this.#db.close();
    });
  }

  /** Closes the file and takes it out of the pool. */
  discard(): void {
    try {
      // Ends the statements as well, and does nothing when it is closed. There
      // is none when the constructor could not open the file.
      this.#db?.close();
      this.#pool.remove(this.#id);
    } catch (cause) {
      // Why the import failed matters more, so this one is only reported.
      reportError(this.#log.explain(cause));
    }
  }

  /** Runs one step of the import, gives its result and makes its error clear. */
  #run<T>(step: () => T): T {
    try {
      return step();
    } catch (cause) {
      throw writeFailure(cause, this.#log);
    }
  }
}
