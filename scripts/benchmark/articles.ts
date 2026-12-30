// The HTML articles of the benchmark dictionary, of the lengths of real ones.
import type { Random } from "./words.ts";

/** How many words the running text of the articles is cut from. */
const FILLER_WORDS = 20_000;

/**
 * Makes the article of one Headword at a time: a paragraph of 100 to 600 bytes,
 * short ones more often than long ones, as in a real dictionary. Its text is
 * cut from one long text of `vocabulary`, so that 200,000 articles cost little.
 * With 267 bytes on average their .dict also stays within what `dictzip` can
 * pack, about 67 MB.
 */
export function articleMaker(
  random: Random,
  vocabulary: readonly string[],
): (headword: string) => string {
  const filler = Array.from(
    { length: FILLER_WORDS },
    () => vocabulary[random(vocabulary.length)],
  ).join(" ");
  return (headword) => {
    const size = 100 + Math.floor((random(1000) / 1000) ** 2 * 501);
    const start = `<p><b>${headword}</b> <i>noun</i> `;
    const end = "</p>";
    const length = size - start.length - end.length;
    const from = random(filler.length - length);
    return start + filler.slice(from, from + length) + end;
  };
}
