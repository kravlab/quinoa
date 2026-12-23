// What every Logger must do (ERR-17). The same suite checks the platform
// implementation and the fake the unit tests use, so that the fake cannot drift
// from the real thing.
//
// It says nothing about the output format: each implementation brings its own
// way to read back what it wrote.
import { describe, expect, it } from "vitest";
import type { LogEntry, Logger } from "./logger.ts";

/** A Logger together with the means to see where its entries went. */
export interface LoggerUnderTest {
  readonly logger: Logger;
  /**
   * What has reached the destination of the logger: one record for each call of
   * `log`, oldest first, read back from that destination and not from the
   * entries passed in. `code`, `level`, `params` and `cause` of a record are the
   * values found there, and `cause` is the value itself, not a rendering of it,
   * so that the stack of an Error survives (ERR-14). A record of an entry without
   * a cause may leave `cause` out or set it to undefined.
   */
  written(): readonly LogEntry[];
}

/**
 * Runs the contract against one implementation. `create` is called once per test,
 * so that no test sees what another one logged.
 */
export function describeLoggerContract(
  name: string,
  create: () => LoggerUnderTest,
): void {
  describe(`${name} as Logger`, () => {
    it("writes code, level, params and cause of every level, in order", () => {
      const { logger, written } = create();
      const cause = new Error("disk gone");
      const entries: LogEntry[] = [
        {
          code: "open.video-cannot-open",
          level: "error",
          params: { file: "a.mp4", reason: "unreadable" },
          cause,
        },
        {
          code: "open.files-ignored",
          level: "warning",
          params: { names: ["b.txt", "c.srt"] },
          cause,
        },
        { code: "app.unexpected-error", level: "log-only", params: {}, cause },
      ];

      for (const entry of entries) logger.log(entry);

      const records = written();
      expect(records).toEqual(entries);
      for (const record of records) expect(record.cause).toBe(cause);
    });

    it("accepts an entry without a cause", () => {
      const { logger, written } = create();
      const entry: LogEntry = {
        code: "open.no-single-video",
        level: "error",
        params: {},
      };

      logger.log(entry);

      expect(written()).toEqual([entry]);
    });

    // A rejection can carry anything, so a cause need not be an Error.
    it("accepts a cause that is not an Error", () => {
      const { logger, written } = create();
      const cause = { status: 7 };

      logger.log({
        code: "app.unexpected-error",
        level: "error",
        params: {},
        cause,
      });

      expect(written().map((record) => record.cause)).toEqual([cause]);
      expect(written()[0]?.cause).toBe(cause);
    });
  });
}
