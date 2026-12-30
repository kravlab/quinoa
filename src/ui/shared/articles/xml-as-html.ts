// Makes XML readable for the parser of HTML, which reads some of it otherwise but,
// unlike a parser of XML, never fails on the mistakes of a dictionary.

/** `text` as markup that means just this text. */
const escaped = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

/**
 * `xml` with its CDATA sections as text, since HTML would drop them. One without an
 * end goes to the end of the article.
 */
export const cdataAsText = (xml: string): string =>
  xml.replaceAll(/<!\[CDATA\[([^]*?)(?:\]\]>|$)/g, (_, text: string) =>
    escaped(text),
  );

/**
 * `xml` with its CDATA sections as text, and with an end tag for every element that
 * is closed at once: HTML goes on in `<k/>`, but for a line break.
 */
export const xmlAsHtml = (xml: string): string =>
  cdataAsText(xml).replaceAll(
    /<(?!br\b)([a-z][\w:.-]*)((?:\s[^<>]*)?)\/>/gi,
    "<$1$2></$1>",
  );
