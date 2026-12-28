// What the commands of the scripts share: the --wait option and the report.
import { parseArgs } from "node:util";

/** The pause between two attempts of a check of a published address. */
export const CHECK_PAUSE_MS = 5_000;

/** What a run of a command prints and the code it exits with. */
export interface CliResult {
  code: number;
  lines: string[];
}

/** The arguments of a command that keeps checking a published address. */
export interface WaitArgs {
  positionals: string[];
  /**
   * For how long a failing check is repeated; undefined when --wait is not a
   * number of seconds, zero or more.
   */
  waitMs: number | undefined;
}

/** Reads `args` of a command whose --wait defaults to `defaultSeconds`. */
export function parseWaitArgs(
  args: string[],
  defaultSeconds: number,
): WaitArgs {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { wait: { type: "string", default: String(defaultSeconds) } },
  });
  const seconds = Number(values.wait);
  return { positionals, waitMs: seconds >= 0 ? seconds * 1000 : undefined };
}

/** Prints the lines of `result` and sets the exit code of the process. */
export function report({ code, lines }: CliResult): void {
  for (const line of lines) console[code === 0 ? "log" : "error"](line);
  process.exitCode = code;
}
