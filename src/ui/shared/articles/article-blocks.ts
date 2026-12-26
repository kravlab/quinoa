// Turns the contents of an article into what is shown of them, by their StarDict
// type (POP-14).
import type { ArticleContent } from "../../../core/translation/translation-source.ts";
import { ArticleBuilder } from "./article-builder.ts";
import type { ArticleBlock, ArticleLook } from "./article-tree.ts";
import { HTML } from "./html-dialect.ts";
import { markupBlocks } from "./markup-article.ts";
import { PANGO } from "./pango-dialect.ts";
import { withoutPowerWordMarks, xmlLines } from "./unmarked.ts";
import { wikiText } from "./wiki-text.ts";
import { XDXF } from "./xdxf-dialect.ts";

/** A text as it was written, but for the empty lines around it. */
function plain(body: string, look: ArticleLook = {}): ArticleBlock[] {
  const builder = new ArticleBuilder();
  builder.addText(body.replaceAll(/\r\n?/g, "\n"), look);
  return builder.finish();
}

/** What is shown of `content`, one block below another. */
export function articleBlocks({
  contentType,
  body,
}: ArticleContent): ArticleBlock[] {
  switch (contentType) {
    case "t":
      return plain(body, { phonetic: true });
    case "h":
      return markupBlocks(body, HTML);
    case "g":
      return markupBlocks(body, PANGO);
    case "x":
      return markupBlocks(body, XDXF);
    case "k":
      return plain(withoutPowerWordMarks(xmlLines(body)));
    case "w":
      return plain(wikiText(body));
    case "n":
      return plain(xmlLines(body));
    case "m":
    case "l":
    case "y":
      return plain(body);
  }
}
