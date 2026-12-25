// The binary files of a StarDict dictionary, written from the format itself.
import { dictzip, gzip } from "./gzip.ts";

/** One field of an article: its StarDict type and its content. */
export interface Field {
  type: string;
  text: string;
}

/** One entry of a dictionary: a record of its `.idx`. */
export interface Entry {
  headword: string;
  synonyms: string[];
  fields: Field[];
}

/** What one dictionary holds and in which form of the format. */
export interface Dictionary {
  /** The base name of its files. */
  name: string;
  bookname: string;
  version: "2.4.2" | "3.0.0";
  /**
   * The `sametypesequence`, which the fields of every entry then follow;
   * without it each field names its type.
   */
  types?: string;
  /** The width of the offsets in `.idx`; 64 needs version 3.0.0. */
  offsetBits: 32 | 64;
  /** Whether `.idx`, `.dict` and `.syn` are written packed. */
  compressed: boolean;
  /** In the order of their articles in the `.dict`. */
  entries: Entry[];
}

/**
 * One field: the content of a lower-case type ends with a zero byte, that of an
 * upper-case one follows its size. With a `sametypesequence` the types are not
 * written and the last field ends with the article, so it needs neither.
 */
function field({ type, text }: Field, named: boolean, last: boolean): Buffer {
  const content = Buffer.from(text);
  const parts = named ? [Buffer.from(type)] : [];
  const open = !named && last;
  if (type === type.toUpperCase()) {
    const size = Buffer.alloc(4);
    size.writeUInt32BE(content.length);
    parts.push(...(open ? [] : [size]), content);
  } else {
    parts.push(content, ...(open ? [] : [Buffer.from([0])]));
  }
  return Buffer.concat(parts);
}

/** The article of an entry, whose fields name their types if `named`. */
function article(fields: Field[], named: boolean): Buffer {
  return Buffer.concat(
    fields.map((one, index) => field(one, named, index === fields.length - 1)),
  );
}

/** The `.idx` record of an entry whose article is `size` bytes at `offset`. */
function idxRecord(
  headword: string,
  offset: number,
  size: number,
  offsetBits: 32 | 64,
): Buffer {
  const numbers = Buffer.alloc(offsetBits / 8 + 4);
  if (offsetBits === 64) numbers.writeBigUInt64BE(BigInt(offset), 0);
  else numbers.writeUInt32BE(offset, 0);
  numbers.writeUInt32BE(size, offsetBits / 8);
  return Buffer.concat([Buffer.from(`${headword}\0`), numbers]);
}

/** The `.syn` record of a synonym of the entry at `index` of the `.idx`. */
function synRecord(synonym: string, index: number): Buffer {
  const number = Buffer.alloc(4);
  number.writeUInt32BE(index);
  return Buffer.concat([Buffer.from(`${synonym}\0`), number]);
}

/** The files of a dictionary, by their names. */
export function dictionaryFiles(dictionary: Dictionary): Map<string, Buffer> {
  const { name, bookname, version, types, offsetBits, compressed, entries } =
    dictionary;
  // Entries that hold the very same fields share one article.
  const ranges = new Map<Field[], { offset: number; size: number }>();
  const articles: Buffer[] = [];
  let end = 0;
  const written = entries.map(({ headword, synonyms, fields }) => {
    let range = ranges.get(fields);
    if (!range) {
      const bytes = article(fields, types === undefined);
      range = { offset: end, size: bytes.length };
      ranges.set(fields, range);
      articles.push(bytes);
      end += bytes.length;
    }
    const record = idxRecord(headword, range.offset, range.size, offsetBits);
    return { headword, synonyms, record };
  });
  const dict = Buffer.concat(articles);
  const sorted = written.toSorted((a, b) =>
    compareWords(a.headword, b.headword),
  );
  const idx = Buffer.concat(sorted.map(({ record }) => record));
  const synonyms = sorted
    .flatMap(({ synonyms }, index) =>
      synonyms.map((synonym) => ({ synonym, index })),
    )
    .toSorted((a, b) => compareWords(a.synonym, b.synonym));
  const ifo = [
    "StarDict's dict ifo file",
    `version=${version}`,
    `bookname=${bookname}`,
    `wordcount=${entries.length}`,
    ...(synonyms.length > 0 ? [`synwordcount=${synonyms.length}`] : []),
    // The size of the .idx as a reader holds it, not as it may be packed.
    `idxfilesize=${idx.length}`,
    ...(offsetBits === 64 ? ["idxoffsetbits=64"] : []),
    ...(types === undefined ? [] : [`sametypesequence=${types}`]),
  ];
  const files = new Map([
    [`${name}.ifo`, Buffer.from(`${ifo.join("\n")}\n`)],
    compressed ? [`${name}.idx.gz`, gzip(idx)] : [`${name}.idx`, idx],
    compressed ? [`${name}.dict.dz`, dictzip(dict)] : [`${name}.dict`, dict],
  ]);
  if (synonyms.length > 0) {
    const syn = Buffer.concat(
      synonyms.map(({ synonym, index }) => synRecord(synonym, index)),
    );
    if (compressed) files.set(`${name}.syn.dz`, dictzip(syn));
    else files.set(`${name}.syn`, syn);
  }
  return files;
}

/** The bytes of `text` with A to Z, and only those, in lower case. */
function asciiLower(text: string): Buffer {
  return Buffer.from(text.replace(/[A-Z]+/g, (run) => run.toLowerCase()));
}

/**
 * The order of `.idx` and `.syn`, which readers search by halving: bytes with
 * the case of ASCII letters ignored, then the bytes themselves.
 */
export function compareWords(a: string, b: string): number {
  return (
    Buffer.compare(asciiLower(a), asciiLower(b)) ||
    Buffer.compare(Buffer.from(a), Buffer.from(b))
  );
}
