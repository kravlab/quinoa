// The invented words of the benchmark data, from a seeded sequence so that the
// same parameters always give the same files.

/** Whole numbers below `limit`, from a sequence that its seed fixes. */
export type Random = (limit: number) => number;

/** The generator mulberry32 with the given seed. */
export function seeded(seed: number): Random {
  let state = seed >>> 0;
  return (limit) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) % limit;
  };
}

/** A part of a syllable, taken by chance. */
const pick = (random: Random, parts: readonly string[]) =>
  parts[random(parts.length)]!;

// No "q" anywhere: words with it are in no dictionary made of these syllables.
const ONSETS = ["", ..."bdfgklmnprstvz"];
const VOWELS = [..."aeiou"];
// Mostly open syllables; the endings are those that the affix rules tell apart.
const CODAS = ["", "", "", "", "", ..."hlmnrstxy"];

/** `count` different words of 2 to 4 syllables each. */
export function words(random: Random, count: number): string[] {
  const found = new Set<string>();
  while (found.size < count) {
    let word = "";
    for (let left = 2 + random(3); left > 0; left -= 1) {
      word += pick(random, ONSETS) + pick(random, VOWELS) + pick(random, CODAS);
    }
    found.add(word);
  }
  return [...found];
}
