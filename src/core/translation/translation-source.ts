// The seam between core and whatever translates a Word or a sentence (ARCH-16,
// ARCH-17).
import type { Report } from "../codes.ts";
import type { Observable } from "../observable.ts";

/** What a request asks to translate. */
export type TranslationKind = "word" | "sentence";

/** One thing to translate. */
export interface TranslationRequest {
  readonly text: string;
  readonly kind: TranslationKind;
  /** The text of the Cue that `text` came from. */
  readonly context: string;
}

/** The StarDict types, one letter each, that an article is shown of (POP-14). */
export type ArticleContentType =
  "m" | "l" | "t" | "y" | "h" | "g" | "x" | "k" | "w" | "n";

/** One piece of an article. */
export interface ArticleContent {
  /** The StarDict type, one letter, which says how `body` is to be read (POP-14). */
  readonly contentType: ArticleContentType;
  readonly body: string;
}

/** One entry a source has for a request. */
export interface Article {
  /** May differ from the text of the request. */
  readonly headword: string;
  /** In the order in which they are to be shown; none when there is no more to show. */
  readonly contents: readonly ArticleContent[];
}

/** How a lookup that was not cancelled ends. */
export type TranslationResult =
  | { readonly kind: "not-found" }
  /**
   * The error code with its parameters, which the UI turns into text, and what
   * caused it, which only the log gets.
   */
  | {
      readonly kind: "failed";
      readonly report: Report;
      readonly cause?: unknown;
    }
  /** `articles` is never empty: a source with none answers "not-found". */
  | { readonly kind: "found"; readonly articles: readonly Article[] };

/** One configured place a translation comes from. */
export interface TranslationSource {
  /** Unique among all sources, and stable. */
  readonly id: string;
  /** The title of its Tab. */
  readonly name: string;
  /**
   * What it was made from: a source with the same value and another id is a new
   * import of the same thing (DICT-31). Without it there is no such source.
   */
  readonly original?: string;
  readonly translates: readonly TranslationKind[];
  /**
   * The result appears inside the Tab, or behind a button that opens a URL in a
   * new browser tab.
   */
  readonly shownIn: "tab" | "browser-tab";
  /**
   * Rejects with `signal.reason` when `signal` fires, also if it already has
   * (ARCH-23), and otherwise only for a bug: an expected failure is a result.
   */
  lookUp(
    request: TranslationRequest,
    signal: AbortSignal,
  ): Promise<TranslationResult>;
}

/** One kind of Translation source, such as the imported dictionary. */
export interface TranslationSourceType {
  readonly id: string;
  /** The configured sources of this type, in the order of their Tabs. */
  readonly sources: Observable<readonly TranslationSource[]>;
  /**
   * Whether another tab made the change that led to the `sources` of now, which an
   * open pop-up follows in another way (POP-27). A type without it changes only in
   * this tab.
   */
  isChangedElsewhere?(): boolean;
}
