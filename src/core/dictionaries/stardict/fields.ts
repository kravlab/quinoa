// The typed fields of an article (DICT-5). An article either names the type of
// each field, or all follow the sametypesequence of the dictionary, where the last
// field ends with the article. Both become the second form, so that a reader needs
// to know only one.
import { ImportFailure } from "../dictionary-importer.ts";
import { concatenated } from "../file-chunks.ts";

/** An article as a sametypesequence of `contentType` gives it. */
export interface TypedArticle {
  /** The type of each field, one letter each. */
  readonly contentType: string;
  readonly body: Uint8Array;
}

/** Where one field is in the bytes of its article. */
interface Field {
  /** Its first byte, after the type if that is named. */
  readonly from: number;
  /** Its content, without its size or its zero byte. */
  readonly start: number;
  readonly end: number;
  /** Where the next field starts, or null when the end of a text is missing. */
  readonly next: number | null;
}

/** Reads the field that starts at `from`; one of an upper-case type has a size. */
function fieldAt(bytes: Uint8Array, type: string, from: number): Field {
  if (type >= "a") {
    const zero = bytes.indexOf(0, from);
    if (zero < 0) return { from, start: from, end: bytes.length, next: null };
    return { from, start: from, end: zero, next: zero + 1 };
  }
  const start = from + 4;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const end = start <= bytes.length ? start + view.getUint32(from) : Infinity;
  if (end > bytes.length) {
    throw new ImportFailure("damaged", "A field is longer than its article.");
  }
  return { from, start, end, next: end };
}

/** Turns an article that names its types into the other form. */
function withoutNames(bytes: Uint8Array): TypedArticle {
  let contentType = "";
  const parts: Uint8Array[] = [];
  let last: Field | null = null;
  for (let at = 0; at < bytes.length; at = last.next ?? bytes.length) {
    // Not the last after all, so it keeps its zero byte or its size.
    if (last) parts.push(bytes.subarray(last.from, at));
    const type = String.fromCharCode(bytes[at]!);
    if (!/[a-z]/i.test(type)) {
      throw new ImportFailure("damaged", "A field has no letter as its type.");
    }
    contentType += type;
    last = fieldAt(bytes, type, at + 1);
  }
  if (last) parts.push(bytes.subarray(last.start, last.end));
  return { contentType, body: concatenated(parts) };
}

/**
 * How many of the types the article has fields for: a text without its zero byte
 * goes to the end of the article, whatever fields should follow. A sized field
 * that would start at the end of the article is not there, nor is any after it,
 * so an empty article has none if its first type is upper-case.
 */
function fieldCount(bytes: Uint8Array, types: string): number {
  let at = 0;
  // The last field has neither a size nor a zero byte to look for.
  for (let index = 0; index < types.length - 1; index += 1) {
    const type = types[index]!;
    // It has no room even for its size, which is not a size cut off.
    if (type < "a" && at === bytes.length) return index;
    const { next } = fieldAt(bytes, type, at);
    if (next === null) return index + 1;
    at = next;
  }
  return types.length;
}

/**
 * The article in these bytes of the .dict; `types` is the sametypesequence, or
 * null when the article names its types.
 */
export function typedArticle(
  bytes: Uint8Array,
  types: string | null,
): TypedArticle {
  if (types === null) return withoutNames(bytes);
  return { contentType: types.slice(0, fieldCount(bytes, types)), body: bytes };
}
