// The one way core announces a code: it is always logged (ERR-17), and whether a
// Notice is added follows the code catalog (ERR-2).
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
   * The operation behind `code` has succeeded, which ends its series: the next
   * failure gives a Notice again (ERR-9, ERR-21).
   */
  succeeded(code: CodeId): void;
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
  return {
    report(report, cause) {
      const { code, params } = report;
      const { level, notice } = CODES[code];
      logger.log({ code, level, params, cause });
      if (notice === "never" || openSeries.has(code)) return;
      if (notice === "once-per-series") openSeries.add(code);
      notices.add(report);
    },
    succeeded(code) {
      openSeries.delete(code);
    },
  };
}
