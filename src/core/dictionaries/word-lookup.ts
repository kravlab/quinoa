// How a Word is searched for in one dictionary (DICT-14 to DICT-19).
import type { StoredArticle, TermKind } from "./dictionary-store.ts";
import { ANY_APOSTROPHE, ANY_HYPHEN, normalizeKey } from "./key-normalizer.ts";

/**
 * Searches one dictionary for a key, as `DictionaryStore.find` does. Cancelling is
 * up to whoever made it: what it rejects with ends the lookup.
 */
export type FindByKey = (
  by: "primary" | "secondary",
  key: string,
) => Promise<readonly StoredArticle[]>;

/** The order of the articles by what led to them (DICT-15); 0 is in `rankOf`. */
const KIND_RANKS: Readonly<Record<TermKind, number>> = {
  headword: 1,
  synonym: 2,
  form: 3,
};

/** The place of an article for `text`: the Headword just as written goes first. */
function rankOf({ headword, kind }: StoredArticle, text: string): number {
  return kind === "headword" && headword === text ? 0 : KIND_RANKS[kind];
}

/** One way to search for a Word; it finds nothing when it does not fit the Word. */
type LookupStep = (
  text: string,
  find: FindByKey,
) => Promise<readonly StoredArticle[]>;

/**
 * In the order in which they are tried (DICT-14). A step for closed compounds
 * would be one more at the end (SEAM-7).
 */
const STEPS: readonly LookupStep[] = [byKeys, byApostropheParts, byHyphens];

/**
 * The articles for a Word, in the order in which they are to be shown; none when
 * no step finds anything.
 */
export async function lookUpWord(
  text: string,
  find: FindByKey,
): Promise<readonly StoredArticle[]> {
  for (const step of STEPS) {
    const found = await step(text, find);
    if (found.length > 0) return found;
  }
  return [];
}

/** Two letters with anything around them: a part with fewer is no Word to find. */
const TWO_LETTERS = /\p{L}.*\p{L}/su;

/**
 * The articles of all these parts of a Word, each part of 2 or more letters
 * searched for as a Word, but only the first of those with one primary key.
 */
async function byParts(
  parts: readonly string[],
  find: FindByKey,
): Promise<readonly StoredArticle[]> {
  const found: StoredArticle[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const { primary } = normalizeKey(part);
    if (!TWO_LETTERS.test(part) || seen.has(primary)) continue;
    seen.add(primary);
    found.push(...(await lookUpWord(part, find)));
  }
  return found;
}

/** What is between the apostrophes, the last part first (DICT-17). */
async function byApostropheParts(
  text: string,
  find: FindByKey,
): Promise<readonly StoredArticle[]> {
  const parts = text.split(ANY_APOSTROPHE);
  return parts.length > 1 ? byParts(parts.toReversed(), find) : [];
}

/**
 * The text without its hyphens, by its keys alone, and when that misses what is
 * between them, in text order (DICT-18).
 */
async function byHyphens(
  text: string,
  find: FindByKey,
): Promise<readonly StoredArticle[]> {
  const parts = text.split(ANY_HYPHEN);
  if (parts.length === 1) return [];
  const joined = await byKeys(parts.join(""), find);
  return joined.length > 0 ? joined : byParts(parts, find);
}

/** The primary key, and the secondary one when that misses (DICT-15, DICT-16). */
async function byKeys(
  text: string,
  find: FindByKey,
): Promise<readonly StoredArticle[]> {
  const keys = normalizeKey(text);
  // The secondary key also when both are equal: "cafe" finds "café" only there.
  for (const by of ["primary", "secondary"] as const) {
    // Nothing but punctuation has an empty key, and no Word is meant by it.
    if (keys[by] === "") continue;
    const found = await find(by, keys[by]);
    if (found.length > 0) {
      // Stable, so articles of one rank keep the order of the dictionary.
      return found.toSorted((a, b) => rankOf(a, text) - rankOf(b, text));
    }
  }
  return [];
}
