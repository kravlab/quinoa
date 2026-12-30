// What an article is on the screen, as plain data: the limited subset of POP-14.
// Nothing of the markup it came from is left in it, so that a component can draw
// it as text without trusting the dictionary.

/** How a piece of text looks. */
export interface ArticleLook {
  readonly bold?: boolean;
  readonly italic?: boolean;
  /** A CSS colour that refers to nothing else, and is opaque. */
  readonly colour?: string;
  /** Whether it says how something is pronounced. */
  readonly phonetic?: boolean;
}

/** A piece of text with one look. */
export interface ArticleRun extends ArticleLook {
  /** A "\n" in it is a line break, and its spaces are to be kept. */
  readonly text: string;
}

/** What stands on lines of its own. */
export type ArticleBlock =
  | { readonly kind: "paragraph"; readonly runs: readonly ArticleRun[] }
  | {
      readonly kind: "list";
      /** Whether its items are numbered. */
      readonly ordered: boolean;
      readonly items: readonly (readonly ArticleBlock[])[];
    };
