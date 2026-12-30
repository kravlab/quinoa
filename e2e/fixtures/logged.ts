// What the app logs, as the guard reports it (ERR-14).
import type { CodeId } from "../../src/core/codes.ts";

/**
 * The guard's report of the app logging `code` as an error, from the start of
 * the report up to and including what `cause` matches right after the code, its
 * level and its parameters.
 */
export function loggedError(code: CodeId, cause: RegExp): RegExp {
  const name = code.replaceAll(".", "\\.");
  return new RegExp(
    `^console error: ${name} \\{level: error, params: Object\\} (?:${cause.source})`,
  );
}
