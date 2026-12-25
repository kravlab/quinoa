// Which dictionaries the fixtures are, and what of the word list each holds.
import type { Dictionary, Entry } from "./format.ts";
import type { Source, SourceWord } from "./source.ts";

/** The entry of a word whose article is its definition as plain text. */
function plainEntry({
  headword,
  synonyms = [],
  definition,
  repeat = 1,
}: SourceWord): Entry {
  const text = definition.repeat(repeat);
  return { headword, synonyms, fields: [{ type: "m", text }] };
}

/** The same entry with a stand-in for a transcription before the text. */
function phoneticEntry(word: SourceWord): Entry {
  const entry = plainEntry(word);
  const phonetic = { type: "t", text: `/${entry.headword}/` };
  return { ...entry, fields: [phonetic, ...entry.fields] };
}

/** The dictionaries that the importer has to read in full. */
export function dictionaries({ words, typed, shared }: Source): Dictionary[] {
  return [
    // The simplest form: version 2.4.2, one type, nothing packed, synonyms.
    {
      name: "plain",
      bookname: "Quinoa fixture: plain text",
      version: "2.4.2",
      types: "m",
      offsetBits: 32,
      compressed: false,
      entries: words.map(plainEntry),
    },
    // Version 3.0.0 with 64-bit offsets, two types and every file packed.
    {
      name: "compressed",
      bookname: "Quinoa fixture: compressed",
      version: "3.0.0",
      types: "tm",
      offsetBits: 64,
      compressed: true,
      entries: words.map(phoneticEntry),
    },
    // No sametypesequence: several fields of different types in one article,
    // one of them of an upper-case type, which gives its size.
    {
      name: "typed",
      bookname: "Quinoa fixture: typed fields",
      version: "3.0.0",
      offsetBits: 32,
      compressed: false,
      entries: typed.map(({ headword, synonyms = [], fields }) => ({
        headword,
        synonyms,
        fields,
      })),
    },
    // HTML articles that several headwords share: their ranges of the .dict
    // follow the word list, not the order of the .idx. It has no .syn.
    {
      name: "shared",
      bookname: "Quinoa fixture: shared articles",
      version: "2.4.2",
      types: "h",
      offsetBits: 32,
      compressed: false,
      entries: shared.flatMap(({ headwords, html }) => {
        const fields = [{ type: "h", text: html }];
        return headwords.map((headword) => ({
          headword,
          synonyms: [],
          fields,
        }));
      }),
    },
  ];
}
