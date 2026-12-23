import type { LogEntry, Logger } from "../logger.ts";

/** Stands in for the console in unit tests and keeps what was logged. */
export class RecordingLogger implements Logger {
  readonly #entries: LogEntry[] = [];

  /** Everything logged so far, oldest first. */
  get entries(): readonly LogEntry[] {
    return this.#entries;
  }

  /** Keeps the entry. */
  log(entry: LogEntry): void {
    this.#entries.push(entry);
  }
}
