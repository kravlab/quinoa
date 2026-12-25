// What the good dictionaries hold, as a file for the tests of the importer: it
// is made from the word list, not from the binary files, so that those tests
// have a truth of their own.
import { compareWords, type Dictionary } from "./format.ts";

/**
 * The text of `expected.json`: per dictionary its bookname and, in the order of
 * the word list, each entry with the types and contents of its fields; the
 * synonyms in the order the `.syn` lists them.
 */
export function expectedJson(dictionaries: Dictionary[]): string {
  const expected = Object.fromEntries(
    dictionaries.map(({ name, bookname, entries }) => [
      name,
      {
        bookname,
        entries: entries.map(({ headword, synonyms, fields }) => ({
          headword,
          synonyms: synonyms.toSorted(compareWords),
          types: fields.map(({ type }) => type).join(""),
          texts: fields.map(({ text }) => text),
        })),
      },
    ]),
  );
  return `${JSON.stringify(expected, null, 2)}\n`;
}
