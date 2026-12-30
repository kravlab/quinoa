// The Logger of the app: the console of the browser and nothing else (ERR-17).
import type { Level } from "../core/codes.ts";
import type { Logger } from "../core/logger.ts";

/** The part of the console the logger writes to. */
export type ConsoleSink = Pick<Console, "error" | "warn" | "info">;

/** Not `debug` for log-only: Chrome hides that until the user asks for it. */
const METHODS: Record<Level, keyof ConsoleSink> = {
  error: "error",
  warning: "warn",
  "log-only": "info",
};

/**
 * A logger that makes one call of `sink` per entry: the code, then the level and
 * the parameters, then the cause if there is one. The cause is handed over as it
 * is, so that the console shows its stack and its own causes (ERR-14).
 */
export function createConsoleLogger(sink: ConsoleSink = console): Logger {
  return {
    log({ code, level, params, cause }) {
      const thrown = cause === undefined ? [] : [cause];
      sink[METHODS[level]](code, { level, params }, ...thrown);
    },
  };
}
