// What is shown of a stored article: the reverse of fields.ts, which says how the
// fields are stored (DICT-5, POP-14).
import type {
  ArticleContent,
  ArticleContentType,
} from "../../translation/translation-source.ts";

/**
 * The types that POP-14 has a form for; every one of them is a text. The compiler
 * demands each of them here, and no other.
 */
const SHOWN_TYPES: Readonly<Record<ArticleContentType, true>> = {
  m: true,
  l: true,
  t: true,
  y: true,
  h: true,
  g: true,
  x: true,
  k: true,
  w: true,
  n: true,
};

/** Whether a field of this type is shown. */
const isShown = (type: string): type is ArticleContentType =>
  Object.hasOwn(SHOWN_TYPES, type);

/**
 * The fields of a stored article that can be shown, in their order.
 * `decodeUtf8` never fails: what is invalid becomes U+FFFD.
 */
export function articleContents(
  types: string,
  body: Uint8Array,
  decodeUtf8: (bytes: Uint8Array) => string,
): ArticleContent[] {
  const contents: ArticleContent[] = [];
  const view = new DataView(body.buffer, body.byteOffset, body.length);
  let at = 0;
  for (const contentType of types) {
    if (contentType < "a") {
      // A sized field, none of which is shown. The last one has no size, and
      // nothing after a size that is cut off can be found.
      if (at + 4 > body.length) break;
      at += 4 + view.getUint32(at);
      continue;
    }
    // Only the last text may lack its zero byte.
    const zero = body.indexOf(0, at);
    const end = zero < 0 ? body.length : zero;
    if (isShown(contentType)) {
      const text = decodeUtf8(body.subarray(at, end));
      if (text !== "") contents.push({ contentType, body: text });
    }
    at = end + 1;
  }
  return contents;
}
