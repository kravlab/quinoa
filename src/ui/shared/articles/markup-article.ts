// Reads an article content with markup into the limited subset of POP-14. The markup
// is parsed in a document of its own, in which nothing runs and nothing loads.
import { ArticleBuilder } from "./article-builder.ts";
import type { ArticleBlock, ArticleLook } from "./article-tree.ts";
import { lookWithin, type Dialect, type ElementRole } from "./element-role.ts";
import { isTangled } from "./is-tangled.ts";
import { xmlLines } from "./unmarked.ts";

/**
 * The elements whose text is none of the article: code, what stands for an
 * embedded file, and what tells about the document. The head is never read.
 */
const FOREIGN: ReadonlySet<string> = new Set(
  (
    "script style template title iframe object applet noembed noframes " +
    "svg canvas video audio"
  ).split(" "),
);

/**
 * The blocks of an article that is written in `dialect`; only its lines of text when
 * its markup is too much for the parser.
 */
export function markupBlocks(body: string, dialect: Dialect): ArticleBlock[] {
  // The parser of HTML reads the other languages too: it never fails.
  const html = dialect.prepare?.(body) ?? body;
  const builder = new ArticleBuilder();
  if (isTangled(html)) {
    builder.addText(xmlLines(html), {});
    return builder.finish();
  }
  const root = new DOMParser().parseFromString(html, "text/html").body;
  /** What the elements around the walk make of a text. */
  let around: { look: ArticleLook; keepsSpace: boolean } = {
    look: {},
    keepsSpace: dialect.keepsSpace,
  };
  /** What is still to do, the next at the end: a node, or the end of an element. */
  const ahead: (Node | (() => void))[] = [...root.childNodes].reverse();

  /** Tells the builder that an element of this kind begins. */
  function begin(kind: ElementRole["kind"]): void {
    switch (kind) {
      case "break":
        return builder.addBreak();
      case "block":
        return builder.endParagraph();
      case "item":
        return builder.beginItem();
      case "list":
      case "ordered-list":
        return builder.beginList(kind === "ordered-list");
    }
  }

  /** Tells the builder that an element of this kind has ended. */
  function end(kind: ElementRole["kind"]): void {
    switch (kind) {
      case "cell":
        return builder.addCollapsed(" ", around.look);
      case "block":
      case "item":
        return builder.endParagraph();
      case "list":
      case "ordered-list":
        return builder.endList();
    }
  }

  /** Begins an element and puts what is in it ahead. */
  function enter(element: Element): void {
    if (FOREIGN.has(element.localName)) return;
    const { kind, look, keepsSpace } = dialect.roleOf(element);
    if (kind === "foreign") return;
    const outer = around;
    around = {
      look: lookWithin(outer.look, look),
      keepsSpace: keepsSpace ?? outer.keepsSpace,
    };
    begin(kind);
    ahead.push(() => {
      around = outer;
      end(kind);
    });
    for (let child = element.lastChild; child; child = child.previousSibling) {
      ahead.push(child);
    }
  }

  // A loop and no recursion, which could overflow the stack.
  for (let next = ahead.pop(); next; next = ahead.pop()) {
    if (typeof next === "function") next();
    else if (next instanceof Element) enter(next);
    else if (next instanceof Text) {
      const { look, keepsSpace } = around;
      if (keepsSpace) builder.addText(next.data, look);
      else builder.addCollapsed(next.data, look);
    }
  }
  return builder.finish();
}
