// Takes the markup of MediaWiki away from an article (type w), as far as its text is
// readable without knowing the wiki that it is from (POP-14).
import { decoded, TAG } from "./unmarked.ts";

/** How deep templates and links within each other are read; deeper ones stay. */
const MAX_LEVELS = 10;

/** `text` with what `pattern` finds replaced, the innermost first. */
function replaceNested(
  text: string,
  pattern: RegExp,
  replace: (inner: string) => string,
): string {
  let before = text;
  for (let level = 0; level < MAX_LEVELS; level++) {
    const after = before.replaceAll(pattern, (_, inner: string) =>
      replace(inner),
    );
    if (after === before) break;
    before = after;
  }
  return before;
}

/**
 * What stands for the template `name|value|name=value`: its values, or its name when
 * it has none. What the wiki would make of them is not known.
 */
function templateText(inner: string): string {
  const [name = "", ...values] = inner.split("|");
  if (values.length === 0) return name.trim();
  return values
    .map((value) => value.replace(/^[\p{L}\p{N}\s_-]+=/u, "").trim())
    .filter((value) => value !== "")
    .join(", ");
}

/** The text of the link `target|text`; a file and a category have none. */
function linkText(inner: string): string {
  if (/^\s*(file|image|media|category)\s*:/i.test(inner)) return "";
  const parts = inner.split("|");
  return parts.at(-1) || parts[0]!;
}

/** A line without the marks of a heading, a list or a rule. */
function lineText(line: string): string {
  const text = line.trim();
  if (/^=.+=$/.test(text)) {
    return text
      .replace(/^={1,6}/, "")
      .replace(/={1,6}$/, "")
      .trim();
  }
  return line.replace(/^(?:[*#:;]+\s*|-{4,})/, "");
}

/** The readable text of `wiki`. */
export function wikiText(wiki: string): string {
  const untagged = wiki.replaceAll(TAG, (tag) =>
    /^<br\b/i.test(tag) ? "\n" : "",
  );
  const written = replaceNested(untagged, /\{\{([^{}]*)\}\}/g, templateText);
  const linked = replaceNested(written, /\[\[([^[\]]*)\]\]/g, linkText)
    // A link to another site: its address, and maybe its text.
    .replaceAll(
      /\[((?:[a-z]+:)?\/\/[^\s[\]]+)(\s[^[\]]*)?\]/gi,
      (_, address: string, text?: string) => text?.trim() || address,
    );
  return decoded(
    linked.replaceAll(/'{2,}/g, "").split("\n").map(lineText).join("\n"),
  );
}
