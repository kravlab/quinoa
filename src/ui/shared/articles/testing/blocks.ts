// How the tests of the articles write down what they expect, and what they ask for.
import type { ArticleContentType } from "../../../../core/translation/translation-source.ts";
import { articleBlocks } from "../article-blocks.ts";
import type { ArticleBlock, ArticleRun } from "../article-tree.ts";

/** The blocks of a content of this type. */
export const blocksOf = (contentType: ArticleContentType, body: string) =>
  articleBlocks({ contentType, body });

/** A list with these items, each of them given by its blocks. */
export const list = (
  ordered: boolean,
  ...items: ArticleBlock[][]
): ArticleBlock => ({ kind: "list", ordered, items });

/** A paragraph; a string is a run with no look of its own. */
export const paragraph = (...runs: (string | ArticleRun)[]): ArticleBlock => ({
  kind: "paragraph",
  runs: runs.map((run) => (typeof run === "string" ? { text: run } : run)),
});
