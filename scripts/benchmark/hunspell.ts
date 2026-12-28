// The Hunspell pair of the benchmark data: the .dic of the dictionary's
// Headwords and the .aff whose rules give them English-like forms. The .aff and
// the expected forms are both made from one table of rules, without the app's
// affix expander.
import type { Random } from "./words.ts";

/** A rule: what it takes off a word, what it adds and the words it fits. */
type Rule = readonly [strip: string, add: string, condition: string];

/** The suffixes by their flag; a word takes one rule of a flag at most. */
const SUFFIXES: Record<string, readonly Rule[]> = {
  S: [
    ["y", "ies", "[^aeiou]y"],
    ["", "s", "[aeiou]y"],
    ["", "es", "[hsxz]"],
    ["", "s", "[^hsxyz]"],
  ],
  D: [
    ["", "d", "e"],
    ["y", "ied", "[^aeiou]y"],
    ["", "ed", "[aeiou]y"],
    ["", "ed", "[^ey]"],
  ],
  G: [
    ["e", "ing", "e"],
    ["", "ing", "[^e]"],
  ],
  R: [
    ["", "r", "e"],
    ["y", "ier", "[^aeiou]y"],
    ["", "er", "[aeiou]y"],
    ["", "er", "[^ey]"],
  ],
  Y: [
    ["y", "ily", "[^aeiou]y"],
    ["", "ly", "[aeiou]y"],
    ["", "ly", "[^y]"],
  ],
};

/** The prefixes by their flag; each goes with every suffix. */
const PREFIXES: Record<string, string> = { U: "un", A: "re" };

/** One table of the .aff: its head and its rules, which cross with others. */
function table(kind: string, flag: string, rules: readonly Rule[]) {
  return [
    `${kind} ${flag} Y ${rules.length}`,
    ...rules.map(
      ([strip, add, condition]) =>
        `${kind} ${flag} ${strip || "0"} ${add} ${condition}`,
    ),
  ];
}

/** The .aff. */
export const AFF = [
  "SET UTF-8",
  ...Object.entries(SUFFIXES).flatMap(([flag, rules]) =>
    table("SFX", flag, rules),
  ),
  ...Object.entries(PREFIXES).flatMap(([flag, add]) =>
    table("PFX", flag, [["", add, "."]]),
  ),
  "",
].join("\n");

/** The suffix rules with their conditions compiled, once for all words. */
const ENDINGS = new Map(
  Object.entries(SUFFIXES).map(([flag, rules]) => [
    flag,
    rules.map(([strip, add, condition]) => ({
      strip,
      add,
      fits: new RegExp(`${condition}$`),
    })),
  ]),
);

/** The forms that the rules of `flags` make of `word`. */
export function inflections(word: string, flags: string): string[] {
  const suffixed = [...flags].flatMap((flag) => {
    const rule = ENDINGS.get(flag)?.find(({ fits }) => fits.test(word));
    return rule
      ? [word.slice(0, word.length - rule.strip.length) + rule.add]
      : [];
  });
  const prefixed = [...flags].flatMap((flag) => {
    const prefix = PREFIXES[flag];
    return prefix ? [word, ...suffixed].map((form) => prefix + form) : [];
  });
  return [...suffixed, ...prefixed];
}

/**
 * The flags of one entry, by chance: about two and a half forms for an entry on
 * average, far below the limits of DICT-29.
 */
export function entryFlags(random: Random): string {
  /** `flags` for `percent` entries of a hundred. */
  const some = (percent: number, flags: string) =>
    random(100) < percent ? flags : "";
  return [
    some(90, "S"),
    some(40, "DG"),
    some(15, "R"),
    some(15, "Y"),
    some(10, "U"),
    some(7, "A"),
  ].join("");
}

/** The .dic of the entries: their number, then one line for each. */
export function dic(
  entries: readonly { headword: string; flags: string }[],
): string {
  const lines = entries.map(({ headword, flags }) =>
    flags ? `${headword}/${flags}` : headword,
  );
  return [entries.length, ...lines, ""].join("\n");
}
