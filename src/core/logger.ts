// The logging seam of ARCH-19: every code reaches it, shown or not (ERR-17).
// core has no console, so platform implements this on it (ARCH-20).
import type { CodeId, Level, Report } from "./codes.ts";

/** One occurrence of a code, as it is logged. */
export interface LogEntry {
  readonly code: CodeId;
  readonly level: Level;
  readonly params: Report["params"];
  /** What was thrown or rejected, when the code comes from a failure. */
  readonly cause?: unknown;
}

/** The seam through which core keeps a record of what happened. */
export interface Logger {
  /** Records one occurrence; called for every report, shown to the user or not. */
  log(entry: LogEntry): void;
}
