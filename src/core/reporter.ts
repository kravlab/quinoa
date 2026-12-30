// The one way core announces a code: it is always logged (ERR-17), and whether a
// Notice is added follows the code catalog (ERR-2) unless the caller wants none.
import { CODES, type CodeId, type Report } from "./codes.ts";
import type { Logger } from "./logger.ts";
import type { Notices } from "./notices.ts";

/** Takes the codes core raises. */
export interface Reporter {
  /**
   * Logs the code, with `cause` if it comes from a failure, and adds its Notice
   * if the code catalog gives it one now (ERR-2, ERR-9).
   */
  report(report: Report, cause?: unknown): void;
  /**
   * The same without a Notice, for an occurrence that the specification keeps
   * from giving the one that its code has otherwise (STORE-18, DICT-20).
   */
  logOnly(report: Report, cause?: unknown): void;
  /** Call it when an operation that may end the series of `code` begins. */
  attempt(code: CodeId): Attempt;
  /** Closes Notices whose cause is gone, as `Notices.closeAll` does (ERR-6). */
  readonly closeNotices: Notices["closeAll"];
  /** Changes what open Notices say, as `Notices.update` does (BUILD-12). */
  readonly updateNotices: Notices["update"];
}

/** One run of an operation whose success ends the series of a code. */
export interface Attempt {
  /**
   * The operation has succeeded, which ends the series: the next failure gives a
   * Notice again (ERR-9). Unless the code was reported since the attempt began:
   * this success says nothing about that failure (ERR-21), and it gives false,
   * so that the caller leaves the Notice about that failure alone.
   */
  succeeded(): boolean;
}

/** A reporter that writes to `logger` and `notices`. */
export function createReporter({
  logger,
  notices,
}: {
  logger: Logger;
  notices: Notices;
}): Reporter {
  /** The once-per-series codes that have had their Notice (ERR-9). */
  const openSeries = new Set<CodeId>();
  /** How many times each code has been reported. */
  const reports = new Map<CodeId, number>();
  /** Logs a report and counts it. */
  const logOnly = ({ code, params }: Report, cause?: unknown) => {
    reports.set(code, (reports.get(code) ?? 0) + 1);
    logger.log({ code, level: CODES[code].level, params, cause });
  };
  return {
    logOnly,
    closeNotices: (code, params) => notices.closeAll(code, params),
    updateNotices: (code, params) => notices.update(code, params),
    report(report, cause) {
      logOnly(report, cause);
      const { code } = report;
      const { notice } = CODES[code];
      if (notice === "never" || openSeries.has(code)) return;
      if (notice === "once-per-series") openSeries.add(code);
      notices.add(report);
    },
    attempt(code) {
      const reportsBefore = reports.get(code);
      return {
        succeeded() {
          if (reports.get(code) !== reportsBefore) return false;
          openSeries.delete(code);
          return true;
        },
      };
    },
  };
}
