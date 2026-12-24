// The HTML entities and ASS escapes of SRT text (SUB-23).

// A map, so that only these names are found.
const NAMED = new Map([
  ["&amp;", "&"],
  ["&lt;", "<"],
  ["&gt;", ">"],
  ["&quot;", '"'],
  ["&apos;", "'"],
  ["&nbsp;", "\u00a0"],
  ["&lrm;", "\u200e"],
  ["&rlm;", "\u200f"],
  ["\\N", "\n"],
  ["\\n", "\n"],
  ["\\h", "\u00a0"],
]);

// A numeric entity, a named one or an escape.
const ENCODED = /&#(\d+);|&#x([0-9a-fA-F]+);|&[a-z]+;|\\[Nnh]/g;

/** The character of a code point; 0, a surrogate or one too large has none. */
function toCharacter(code: number): string | null {
  const isSurrogate = code >= 0xd800 && code <= 0xdfff;
  if (code === 0 || isSurrogate || code > 0x10ffff) return null;
  return String.fromCodePoint(code);
}

/**
 * The text with its entities and escapes decoded, in one pass, so that nothing
 * is decoded twice. Whatever is not known stays as it is written.
 */
export function decodeEntities(text: string): string {
  return text.replace(ENCODED, (found, decimal?: string, hex?: string) => {
    if (decimal !== undefined) return toCharacter(Number(decimal)) ?? found;
    if (hex !== undefined) return toCharacter(parseInt(hex, 16)) ?? found;
    return NAMED.get(found) ?? found;
  });
}
