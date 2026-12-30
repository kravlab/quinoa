// What SQLite writes to its log. For an error of the storage it throws only a
// result code, and what the browser really reported reaches nothing but the log.

/** Keeps what SQLite logs until somebody takes it, so that nothing gets lost. */
export class SqliteLog {
  #entries: Error[] = [];

  /** The logger for SQLite: one entry of any number of values. */
  readonly add = (...values: readonly unknown[]): void => {
    const cause = values.find((value) => value instanceof Error);
    this.#entries.push(
      new Error(values.map(String).join(" "), cause && { cause }),
    );
  };

  /**
   * Gives `thrown`, an error of SQLite, the entries as its cause: they are why it
   * was thrown.
   */
  explain(thrown: unknown): unknown {
    // The pool throws some errors itself and logs them as well.
    const others = this.#entries.filter(({ cause }) => cause !== thrown);
    this.#entries = [];
    const cause = joined(others);
    return cause && thrown instanceof Error
      ? Object.assign(thrown, { cause })
      : thrown;
  }

  /** Reports the entries that explain no error as uncaught errors. */
  report(): void {
    for (const entry of this.#entries.splice(0)) reportError(entry);
  }
}

/** The only entry, or an error that lists all of them; none without entries. */
function joined(entries: readonly Error[]): Error | undefined {
  if (entries.length <= 1) return entries[0];
  // A full storage among them decides what the import says of its failure.
  const cause = entries.find(isStorageFull) ?? entries[0];
  return new Error(entries.map(String).join("\n"), { cause });
}

/** The result code of SQLite for a full database; the bits above say more. */
const SQLITE_FULL = 13;

/**
 * Whether the storage is full by the word of SQLite or of the browser, in
 * `error` or in one of its causes.
 */
export function isStorageFull(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const { resultCode } = error as { resultCode?: number };
  return (
    error.name === "QuotaExceededError" ||
    (resultCode !== undefined && (resultCode & 0xff) === SQLITE_FULL) ||
    isStorageFull(error.cause)
  );
}
