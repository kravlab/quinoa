// The SQLite file of one dictionary (DICT-6): its schema, and how it is read.
import type { Database } from "@sqlite.org/sqlite-wasm";
import { describeDictionary } from "../../core/dictionaries/describe-dictionary.ts";
import {
  LookupFailure,
  type StoredArticle,
  type StoredDictionary,
  type TermKind,
} from "../../core/dictionaries/dictionary-store.ts";
import type { DictionaryPool } from "./dictionary-pool.ts";
import type { SqliteLog } from "./sqlite-log.ts";

/**
 * The tables, made before anything is written. A term stands under its primary
 * key at once, so that a second one with the same key and article is ignored.
 */
export const TABLES = `
  CREATE TABLE meta (name TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
  CREATE TABLE article (
    id INTEGER PRIMARY KEY,
    headword TEXT NOT NULL,
    content_type TEXT NOT NULL,
    body BLOB NOT NULL
  );
  CREATE TABLE term (
    key TEXT NOT NULL,
    article_id INTEGER NOT NULL,
    secondary_key TEXT NOT NULL,
    kind INTEGER NOT NULL,
    PRIMARY KEY (key, article_id)
  ) WITHOUT ROWID;
`;

/** The index of the secondary keys, made after all terms are there (DICT-7). */
export const INDEXES = `
  CREATE INDEX term_secondary_key ON term (secondary_key);
`;

/**
 * The version of this schema in `PRAGMA user_version`. Being set once the rest of
 * an import is committed, it also marks the file as complete (DICT-7): SQLite
 * gives 0 without it.
 */
export const DICTIONARY_FILE_VERSION = 1;

/** The result code of SQLite for a file that is damaged somewhere. */
const SQLITE_CORRUPT = 11;
/** The result code of SQLite for a file that does not start as a database does. */
const SQLITE_NOTADB = 26;

/**
 * What to throw for an error of a search: a LookupFailure when SQLite could not
 * read the file (DICT-20), and otherwise the error itself, each with what SQLite
 * logged as its cause.
 */
export function lookupFailure(thrown: unknown, log: SqliteLog): unknown {
  const cause = log.explain(thrown);
  const { resultCode } = cause as { resultCode?: number };
  if (resultCode === undefined) return cause;
  // The bits above say more than what kind of error it is.
  const isDamaged = [SQLITE_CORRUPT, SQLITE_NOTADB].includes(resultCode & 0xff);
  return new LookupFailure(
    isDamaged ? "damaged" : "unreadable",
    "SQLite could not read.",
    { cause },
  );
}

/**
 * Whether the file with this id has the mark of a complete import. One that was
 * interrupted leaves an empty file, one whose first page is all zeros, as SQLite
 * writes that page only at the commit, or, when that was interrupted, one with a
 * first page without the mark and with other pages missing. Throws when the mark
 * cannot be read for any other reason, as the file may have been complete then.
 */
export function isComplete(
  pool: DictionaryPool,
  id: string,
  log: SqliteLog,
): boolean {
  const db = pool.connect(id);
  try {
    // Without it SQLite reads nothing of a file that has fewer pages than its
    // first page says, not even the mark.
    db.exec("PRAGMA writable_schema = ON");
    return db.selectValue("PRAGMA user_version") !== 0;
  } catch (thrown) {
    // Takes from the log what belongs to the error, also when that is expected.
    const cause = log.explain(thrown);
    const { resultCode } = cause as { resultCode?: number };
    if (resultCode === SQLITE_NOTADB && pool.startsBlank(id)) return false;
    throw cause;
  } finally {
    db.close();
  }
}

/** What stands for a kind in the file: the smaller number goes first. */
export const KINDS: readonly TermKind[] = ["headword", "synonym", "form"];

/** The columns of `term` that hold the keys. */
const KEY_COLUMNS = { primary: "key", secondary: "secondary_key" } as const;

/** A complete dictionary, open for reading as long as the Worker lives. */
export class SqliteDictionary {
  /** What the store tells of it. */
  readonly described: StoredDictionary;
  readonly #db: Database;

  /** Opens the file with this id; throws when it cannot be read. */
  constructor(pool: DictionaryPool, id: string) {
    this.#db = pool.connect(id);
    try {
      const meta = this.#db.selectArrays("SELECT name, value FROM meta");
      this.described = describeDictionary(
        id,
        new Map(meta as [string, string][]),
      );
    } catch (cause) {
      this.close();
      throw cause;
    }
  }

  /** Finds articles as `DictionaryStore.find` does. */
  find(by: "primary" | "secondary", key: string): StoredArticle[] {
    // Several terms of an article can share a secondary key: the smallest number
    // is the kind that goes first.
    const rows = this.#db.selectArrays(
      `SELECT headword, min(kind), content_type, body
         FROM term JOIN article ON article.id = article_id
        WHERE ${KEY_COLUMNS[by]} = ?
        GROUP BY article_id
        ORDER BY article_id`,
      [key],
    ) as [string, number, string, Uint8Array][];
    return rows.map(([headword, kind, contentType, body]) => ({
      headword,
      kind: KINDS[kind]!,
      contentType,
      body,
    }));
  }

  /** Ends the connection; nothing may be read then. */
  close(): void {
    this.#db.close();
  }
}
