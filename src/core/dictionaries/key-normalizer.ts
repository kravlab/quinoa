// The keys under which dictionaries are searched: one function, in no
// particular language, for Headwords, synonyms, generated forms and the clicked
// Word (DICT-10 to DICT-12).
import { APOSTROPHES, HYPHENS, LETTER_APOSTROPHE } from "../word-marks.ts";
import { foldCase } from "./case-folding.ts";

/**
 * The version of the rules below, stored with a dictionary: one whose keys were
 * made by another version is imported again (DICT-13).
 */
export const KEY_NORMALIZER_VERSION = 1;

/** The keys of one text: the second is tried only when the first misses (DICT-16). */
export interface LookupKeys {
  readonly primary: string;
  readonly secondary: string;
}

/** Every apostrophe of DICT-10, the modifier letter among them. */
export const ANY_APOSTROPHE = new RegExp(
  `[${APOSTROPHES}${LETTER_APOSTROPHE}]`,
  "gu",
);
/** Every hyphen of DICT-10. */
export const ANY_HYPHEN = new RegExp(`[${HYPHENS}]`, "gu");
const SOFT_HYPHEN = /\u00ad/g;
const PERIOD = /\./g;
/** Punctuation at the start or the end, except parentheses, which stay. */
const EDGE_PUNCTUATION = /^(?:(?![()])\p{P})+|(?:(?![()])\p{P})+$/gu;
const MARK = /\p{M}/gu;

/** The keys of a text (DICT-10, DICT-11); both are empty for punctuation alone. */
export function normalizeKey(text: string): LookupKeys {
  // Before NFKC, which would make a space and a combining accent of U+00B4.
  const mapped = text
    .replace(ANY_APOSTROPHE, "'")
    .replace(ANY_HYPHEN, "-")
    .replace(SOFT_HYPHEN, "");
  // Folding can take a letter apart, which NFC joins again. Spaces are not
  // trimmed, also one that the removed punctuation leaves at an edge.
  const primary = foldCase(mapped.normalize("NFKC"))
    .normalize("NFC")
    .replace(PERIOD, "")
    .replace(EDGE_PUNCTUATION, "");
  const secondary = primary.normalize("NFD").replace(MARK, "").normalize("NFC");
  return { primary, secondary };
}
