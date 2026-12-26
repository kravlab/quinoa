// Takes the markup away from an article content of which only the text is shown
// (POP-14).
import { cdataAsText } from "./xml-as-html.ts";

/**
 * A comment, or a tag of XML or HTML, also one whose name is not in Latin letters. A
 * comment without an end goes to the end of the article.
 */
export const TAG = /<!--[^]*?(?:-->|$)|<[/?!]?[\p{L}_][^<>]*>/gu;

/** `text`, which has no tags any more, with its entities read. */
export const decoded = (text: string): string =>
  new DOMParser().parseFromString(text.replaceAll("<", "&lt;"), "text/html")
    .body.textContent;

/**
 * `text` without the marks PowerWord has within a text: `&b{bold}`, with any
 * character after the "&". They can stand within each other.
 */
export function withoutPowerWordMarks(text: string): string {
  /** How many marks have begun and not ended. */
  let open = 0;
  return text.replaceAll(/&.\{|\}/gsu, (found) => {
    if (found !== "}") open++;
    else if (open === 0) return found;
    else open--;
    return "";
  });
}

/** The text of every element of `xml`, each on a line of its own. */
export const xmlLines = (xml: string): string =>
  decoded(cdataAsText(xml).replaceAll(TAG, "\n"))
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .join("\n");
