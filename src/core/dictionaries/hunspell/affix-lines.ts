// The lines of an .aff before anyone knows what they mean: options with a value
// and tables of several lines.
import { DamagedHunspell } from "./damage.ts";

/** Splits text into lines; both CRLF and LF end one. */
export const linesOf = (text: string) => text.split(/\r?\n/);

/** The fields of a line, which spaces and tabs separate. */
export const fieldsOf = (line: string) =>
  line.split(/[ \t]+/).filter((field) => field !== "");

/** An option as its line says it. */
export interface Option {
  /** The first field after the name, or "" when there is none. */
  readonly value: string;
  /** The number of the line, from 1. */
  readonly line: number;
}

/** The options of an .aff by name. The first line of an option counts. */
export type Options = ReadonlyMap<string, Option>;

/** Reads the options. A name starts its line, so comments are no options. */
export function optionsOf(lines: readonly string[]): Options {
  const options = new Map<string, Option>();
  for (const [index, line] of lines.entries()) {
    const [name, value = ""] = line.split(/[ \t]+/, 2);
    if (!options.has(name!)) options.set(name!, { value, line: index + 1 });
  }
  return options;
}

/**
 * The fields of the rows of a table. Its first line, the one with the number
 * `line`, says in `size` how many lines after it are rows. `isRow` tells whether
 * a line is a whole row of this table; a line that is not is damage.
 */
export function rowsAfter(
  lines: readonly string[],
  line: number,
  size: string | undefined,
  isRow: (fields: readonly string[]) => boolean,
): string[][] {
  const count = Number.parseInt(size ?? "", 10);
  if (!(count > 0)) {
    throw new DamagedHunspell(".aff", line, "the table has no size.");
  }
  const rows: string[][] = [];
  for (let index = line; index < line + count; index += 1) {
    const fields = fieldsOf(lines[index] ?? "");
    if (!isRow(fields)) {
      throw new DamagedHunspell(".aff", index + 1, "a table row is missing.");
    }
    rows.push(fields);
  }
  return rows;
}

/** The rows of the table of an option, whose name comes again in each row. */
export function tableOf(
  lines: readonly string[],
  options: Options,
  name: string,
  width: number,
): string[][] {
  const option = options.get(name);
  if (option === undefined) return [];
  return rowsAfter(
    lines,
    option.line,
    option.value,
    (fields) => fields[0] === name && fields.length >= width,
  );
}
