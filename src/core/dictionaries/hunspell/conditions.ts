// The condition of an affix rule: what the start of a word has to be for a prefix,
// and its end for a suffix.

import { DamagedHunspell } from "./damage.ts";

/** One character of a condition: a set, or the character itself. */
const PARTS = /\[[^\]]*\]?|[^[]/gu;

/** Hunspell refuses a condition for more characters than this. */
const MAX_PARTS = 255;

/** Stands for a character in an expression without any special meaning. */
const literal = (character: string) =>
  `\\u{${character.codePointAt(0)!.toString(16)}}`;

/** What one part of a condition matches: always one whole character. */
function expressionOf(part: string): string {
  if (part === ".") return "[^]";
  if (!part.startsWith("[")) return literal(part);
  const [, not, members] = /^\[(\^?)([^\]]*)/u.exec(part)!;
  return `[${not}${Array.from(members!, literal).join("")}]`;
}

/**
 * Turns a condition into an expression to test a word with. A condition has only
 * ".", "[abc]", "[^abc]" and characters that stand for themselves, "-" as well.
 * The file is untrusted, so nothing of it gets into the expression as it is.
 * `line` is where the condition is, for the case that it is damaged.
 */
export function compileCondition(
  condition: string,
  prefix: boolean,
  line: number,
): RegExp {
  // A condition is a field of a line, so it has at least one character.
  const parts = Array.from(condition.match(PARTS)!, expressionOf);
  if (parts.length > MAX_PARTS) {
    throw new DamagedHunspell(".aff", line, "the condition is too long.");
  }
  const expression = parts.join("");
  return new RegExp(prefix ? `^${expression}` : `${expression}$`, "u");
}
