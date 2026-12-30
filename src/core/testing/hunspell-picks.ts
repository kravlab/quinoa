// What the tests of dictionaries with inflected forms pick (DICT-24, DICT-30).
import type { PickedFile } from "../file-access.ts";
import { FakePickedFile } from "./fake-picked-file.ts";
import { dictionaryFiles } from "./picked-dictionaries.ts";
import { binary, idxRecord } from "./stardict-files.ts";

/** The files of a dictionary `bookname` whose only Headword is `headword`. */
export const dictionaryWithHeadword = (
  headword: string,
  bookname: string,
): PickedFile[] =>
  dictionaryFiles(bookname, {
    ifo: { bookname },
    idx: idxRecord(headword, 0, 3),
  });

/**
 * A .dic of these entries, whose first line says `count`: by default how many
 * there are.
 */
export const dicFile = (
  name: string,
  entries: readonly string[],
  count = entries.length,
): FakePickedFile =>
  new FakePickedFile(name, binary([count, ...entries, ""].join("\n")));

/**
 * A Hunspell pair of which only the .aff is damaged: there is no encoding that
 * it names. The .dic has a word, because an empty one counts as damaged too.
 */
export const damagedPair = (): PickedFile[] => [
  new FakePickedFile("en.aff", binary("SET no-such-encoding\n")),
  new FakePickedFile("en.dic", binary("1\npanic\n")),
];
