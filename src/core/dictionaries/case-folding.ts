// Full Unicode case folding (CaseFolding.txt statuses C and F, without the
// Turkish T mappings) for the keys of dictionaries (DICT-10). JavaScript has no
// such function, and toLowerCase() alone does not make "ß" match "ss".

/**
 * The folding of a code point that upper-casing and then lower-casing gets
 * wrong, or null when those two give it. CaseFolding.txt folds Cherokee to the
 * upper case, and U+0131 and U+1E9E do not fold as their case mappings suggest.
 */
function exception(point: number): string | null {
  // Dotless i: its upper case is "I", which only the T mappings lead back from.
  if (point === 0x131) return "\u0131";
  // Capital sharp s: its lower case is one letter, but it folds to "ss".
  if (point === 0x1e9e) return "ss";
  // Cherokee: the capitals stay, the small letters go to them.
  if (point >= 0x13a0 && point <= 0x13f5) return String.fromCodePoint(point);
  if (point >= 0x13f8 && point <= 0x13fd) {
    return String.fromCodePoint(point - 8);
  }
  if (point >= 0xab70 && point <= 0xabbf) {
    return String.fromCodePoint(point - 0xab70 + 0x13a0);
  }
  return null;
}

/**
 * One code point at a time, so that no letter depends on its neighbours: a
 * capital sigma lower-cases by its place in a word.
 */
function foldCodePoint(character: string): string {
  return (
    exception(character.codePointAt(0)!) ??
    Array.from(character.toUpperCase(), (upper) => upper.toLowerCase()).join("")
  );
}

/** The text in its full case folding; it is not normalized afterwards. */
export function foldCase(text: string): string {
  return Array.from(text, foldCodePoint).join("");
}
