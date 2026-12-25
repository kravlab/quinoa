// Small StarDict dictionaries written by hand, as the user picks them. Every
// content is a binary literal: a text with one character for each byte.
import type { ImportTools } from "../dictionaries/dictionary-importer.ts";
import { stardict } from "../dictionaries/stardict/stardict.ts";
import type { PickedFile } from "../file-access.ts";
import { FakePickedFile } from "./fake-picked-file.ts";
import { importTools } from "./import-tools.ts";

/** The bytes of a binary literal. */
export const binary = (literal: string) =>
  Uint8Array.from(literal, (character) => character.charCodeAt(0));

/** "hello world" as gzip, in two blocks that the fake can unpack. */
export const PACKED_HELLO_WORLD =
  "\x1f\x8b\x08\0\0\0\0\0\0\x03" +
  "\0\x05\0\xfa\xffhello\x01\x06\0\xf9\xff world" +
  "\x85\x11\x4a\x0d\x0b\0\0\0";

/** A number as StarDict writes it: 4 bytes, the high one first. */
export const uint32 = (value: number) =>
  String.fromCharCode(
    ...[24, 16, 8, 0].map((shift) => (value >>> shift) & 0xff),
  );

/** A record of a 32-bit `.idx`: the article is `size` bytes at `offset`. */
export const idxRecord = (headword: string, offset: number, size: number) =>
  `${headword}\0${uint32(offset)}${uint32(size)}`;

/** A record of a `.syn`: another word for the entry at `index` of the `.idx`. */
export const synRecord = (synonym: string, index: number) =>
  `${synonym}\0${uint32(index)}`;

/**
 * Every article of the dictionary in these files, as the StarDict importer gives
 * them; each body as a binary literal.
 */
export async function readStarDict(
  files: readonly PickedFile[],
  tools: ImportTools = importTools(),
) {
  const articles = [];
  const opened = await stardict.open(files, tools);
  for await (const batch of opened.articles()) {
    for (const { body, ...article } of batch) {
      articles.push({ ...article, body: String.fromCharCode(...body) });
    }
  }
  return articles;
}

/** The contents of a dictionary's files. */
export interface StarDictContents {
  /** Lines of the `.ifo` to replace or add; one that is null is left out. */
  readonly ifo?: Readonly<Record<string, string | null>>;
  readonly idx?: string;
  readonly dict?: string;
  /** Without it there is no such file. */
  readonly syn?: string;
}

/**
 * The files `small.ifo`, `small.idx`, `small.dict` and, if given, `small.syn`.
 * Unless told, the dictionary has version 2.4.2, plain text and the one entry
 * "ab" with the article "xyz".
 */
export function starDictFiles({
  ifo = {},
  idx = idxRecord("ab", 0, 3),
  dict = "xyz",
  syn,
}: StarDictContents = {}): FakePickedFile[] {
  const lines = Object.entries({
    version: "2.4.2",
    bookname: "Small",
    wordcount: "1",
    idxfilesize: `${idx.length}`,
    sametypesequence: "m",
    ...ifo,
  }).flatMap(([key, value]) => (value === null ? [] : [`${key}=${value}\n`]));
  return [
    new FakePickedFile("small.ifo", binary(lines.join(""))),
    new FakePickedFile("small.idx", binary(idx)),
    new FakePickedFile("small.dict", binary(dict)),
    ...(syn === undefined
      ? []
      : [new FakePickedFile("small.syn", binary(syn))]),
  ];
}
