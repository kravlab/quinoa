// What a markup language tells about its elements (POP-14).
import type { ArticleLook } from "./article-tree.ts";

/** What an element is for the article. */
export interface ElementRole {
  /**
   * Apart from its text it is nothing, unless this says so: "block" stands on lines
   * of its own, "break" is a line break, "cell" is parted from what follows it,
   * "list", "ordered-list" and "item" are what they say, and "foreign" is no part
   * of the article, not even its text.
   */
  readonly kind?:
    "block" | "break" | "cell" | "list" | "ordered-list" | "item" | "foreign";
  /** What it changes of the look around it. */
  readonly look?: ArticleLook;
  /** Whether the spaces and line breaks in it are shown as they are. */
  readonly keepsSpace?: boolean;
}

/** How a markup language is read. */
export interface Dialect {
  /** Makes an article one that the parser of HTML reads as it is meant. */
  readonly prepare?: (body: string) => string;
  /** What an element means; empty when only its text counts. */
  readonly roleOf: (element: Element) => ElementRole;
  /** As in `ElementRole`, for the whole article. */
  readonly keepsSpace: boolean;
}

/** `outer` with what `change` says; what it leaves open stays as it is. */
export const lookWithin = (
  outer: ArticleLook,
  change: ArticleLook = {},
): ArticleLook => ({
  bold: change.bold ?? outer.bold,
  italic: change.italic ?? outer.italic,
  phonetic: change.phonetic ?? outer.phonetic,
  colour: change.colour ?? outer.colour,
});

/** The elements with these names, which are parted by spaces, have this role. */
export const named = (
  names: string,
  role: ElementRole,
): [name: string, role: ElementRole][] =>
  names.split(" ").map((name) => [name, role]);
