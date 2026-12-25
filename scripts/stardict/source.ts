// The word list the StarDict fixtures are made of, as `words.json` holds it.

/** One word, which the dictionaries of the whole list hold. */
export interface SourceWord {
  headword: string;
  definition: string;
  synonyms?: string[];
  /**
   * How many times over the article holds the definition, for one article long
   * enough to span several chunks of dictzip.
   */
  repeat?: number;
}

/** A word with the fields of its article spelled out. */
export interface SourceTyped {
  headword: string;
  synonyms?: string[];
  fields: { type: string; text: string }[];
}

/** Words that one HTML article serves. */
export interface SourceShared {
  headwords: string[];
  html: string;
}

/** The whole word list. */
export interface Source {
  words: SourceWord[];
  typed: SourceTyped[];
  shared: SourceShared[];
}
