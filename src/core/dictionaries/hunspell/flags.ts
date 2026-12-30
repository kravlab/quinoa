// How a list of flags is written: FLAG names one of these ways.
import type { Option } from "./affix-lines.ts";
import { DamagedHunspell } from "./damage.ts";

/** Splits a list of flags; every flag comes once, in the order of the list. */
export type SplitFlags = (list: string) => readonly string[];

/**
 * A flag as a decimal number, written in one way only so that "012" is "12", or
 * nothing for what is not a flag. As Hunspell does, it reads as far as digits go.
 */
function numberFlag(text: string): string[] {
  const flag = Number.parseInt(text, 10);
  return flag >= 1 && flag <= 65535 ? [String(flag)] : [];
}

/** The ways by the value of FLAG. */
const SPLITTERS: ReadonlyMap<string, SplitFlags> = new Map([
  ["UTF-8", (list: string) => Array.from(list)],
  ["long", (list: string) => list.match(/../gu) ?? []],
  ["num", (list: string) => list.split(",").flatMap(numberFlag)],
]);

/** The way that FLAG names; without it every flag is one character. */
export function splitterOf(flag: Option | undefined): SplitFlags {
  const split = flag ? SPLITTERS.get(flag.value) : Array.from<string>;
  if (!split) {
    throw new DamagedHunspell(
      ".aff",
      flag!.line,
      `"${flag!.value}" is no known kind of flags.`,
    );
  }
  return (list) => [...new Set(split(list))];
}
