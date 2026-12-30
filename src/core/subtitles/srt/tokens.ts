// A line of SRT text as stretches of text and tags (SUB-22).

/** A stretch of text, not yet decoded, or one tag. */
export type Token =
  | { readonly kind: "text"; readonly text: string }
  | {
      readonly kind: "tag";
      readonly closing: boolean;
      /** In lower case. */
      readonly name: string;
      /** What stands between the name and `>`. */
      readonly attributes: string;
    };

/**
 * The tags and text of one line, in order. ASS override blocks `{\…}` are left
 * out; a `<` that starts no tag and a block that is not closed stay as text.
 */
export function tokenize(line: string): Token[] {
  // The start of an override block, or a whole tag: a name is a letter and
  // what follows it. A tag holds no second `<`, so a line is scanned once.
  const markup = /\{\\|<(\/?)([a-z][^\s/<>]*)((?:[\s/][^<>]*)?)>/gi;
  const lastBrace = line.lastIndexOf("}");
  const tokens: Token[] = [];
  let at = 0;

  /** Adds the text from where the last markup ended. */
  function takeText(end: number): void {
    if (end > at) tokens.push({ kind: "text", text: line.slice(at, end) });
  }

  for (let match = markup.exec(line); match; match = markup.exec(line)) {
    const [found, slash, name, attributes] = match;
    if (found === "{\\") {
      // Without a closing brace it is text. Not looking for one then keeps a
      // line full of openings from being searched again from each of them.
      if (markup.lastIndex > lastBrace) continue;
      takeText(match.index);
      markup.lastIndex = line.indexOf("}", markup.lastIndex) + 1;
    } else {
      takeText(match.index);
      tokens.push({
        kind: "tag",
        closing: slash === "/",
        name: name.toLowerCase(),
        attributes,
      });
    }
    at = markup.lastIndex;
  }
  takeText(line.length);
  return tokens;
}
