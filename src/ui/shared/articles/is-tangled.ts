// Tells beforehand that the parser of HTML would not get along with an article.

/**
 * How many elements may be open at once. The time of the parser grows with the
 * square of it, and past some hundred it puts elements in other places.
 */
const MAX_OPEN = 100;

/**
 * The most the open elements times the tags may be: the parser opens an element
 * that a paragraph has cut off again in the next paragraph, and in every other.
 */
const MAX_WORK = 500_000;

/** The elements that never stay open, or that the next of their kind closes. */
const CLOSED_BY_ITSELF = new Set(
  "area br col dd dt hr img input li link meta p source td th tr wbr".split(
    " ",
  ),
);

/**
 * Whether the elements of `html` stand so deep in each other, or so many are not
 * closed, that to parse it would take seconds or more. It counts tags and does not
 * parse: enough for the mistakes of a dictionary, if not for every trick.
 */
export function isTangled(html: string): boolean {
  /** How many elements of each name are open. */
  const openOf = new Map<string, number>();
  let open = 0;
  let mostOpen = 0;
  let tags = 0;
  for (const [, slash, written] of html.matchAll(/<(\/?)([a-z][^\s/<>]*)/gi)) {
    tags++;
    const name = written!.toLowerCase();
    if (CLOSED_BY_ITSELF.has(name)) continue;
    const before = openOf.get(name) ?? 0;
    if (slash && before === 0) continue;
    const change = slash ? -1 : 1;
    openOf.set(name, before + change);
    open += change;
    mostOpen = Math.max(mostOpen, open);
  }
  return mostOpen > MAX_OPEN || mostOpen * tags > MAX_WORK;
}
