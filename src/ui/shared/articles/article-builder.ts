// Puts the blocks of an article together from pieces of text in reading order.
import type { ArticleBlock, ArticleLook, ArticleRun } from "./article-tree.ts";

/**
 * How deep lists stand within each other. More would leave no room for the text on
 * a small screen, and what draws them calls itself for each level.
 */
const MAX_LIST_LEVELS = 6;

/** `look` with only what sets the text off from plain text. */
const marked = ({ bold, italic, phonetic, colour }: ArticleLook) => ({
  ...(bold && { bold }),
  ...(italic && { italic }),
  ...(phonetic && { phonetic }),
  ...(colour && { colour }),
});

/** Whether two pieces of text look the same. */
const looksLike = (one: ArticleLook, other: ArticleLook) =>
  !one.bold === !other.bold &&
  !one.italic === !other.italic &&
  !one.phonetic === !other.phonetic &&
  one.colour === other.colour;

/**
 * `runs` without the empty lines around them and the white space at their end;
 * none when there is nothing to see in them.
 */
function trimmed(runs: readonly ArticleRun[]): ArticleRun[] {
  const text = runs.map((run) => run.text).join("");
  const end = text.trimEnd().length;
  const start = /^(?:\s*\n)?/.exec(text)![0].length;
  let at = 0;
  return runs.flatMap((run) => {
    const from = at;
    at += run.text.length;
    const rest = run.text.slice(
      Math.max(0, start - from),
      Math.max(0, end - from),
    );
    return rest === "" ? [] : [{ ...run, text: rest }];
  });
}

/** `blocks` without the items and lists that hold nothing. */
const withoutEmpty = (blocks: readonly ArticleBlock[]): ArticleBlock[] =>
  blocks.flatMap((block): ArticleBlock[] => {
    if (block.kind === "paragraph") return [block];
    const items = block.items
      .map(withoutEmpty)
      .filter((item) => item.length > 0);
    return items.length > 0 ? [{ ...block, items }] : [];
  });

/** Takes the pieces of one article content. */
export class ArticleBuilder {
  readonly #blocks: ArticleBlock[] = [];
  /** The items of each list that has not ended, the innermost last. */
  readonly #lists: ArticleBlock[][][] = [];
  /** The paragraph that is being written. */
  #runs: ArticleRun[] = [];
  /** The last character of it; a new paragraph begins as after a line break. */
  #last: string | undefined = "\n";

  /** Goes on in the paragraph with `text` as it is. */
  addText(text: string, look: ArticleLook): void {
    const run = this.#runs.at(-1);
    if (run && looksLike(run, look)) {
      this.#runs[this.#runs.length - 1] = { ...run, text: run.text + text };
    } else {
      this.#runs.push({ ...marked(look), text });
    }
    this.#last = text.at(-1);
  }

  /** Goes on in the paragraph; its white space is what HTML makes of it. */
  addCollapsed(text: string, look: ArticleLook): void {
    const collapsed = text.replaceAll(/[ \t\n\f\r]+/g, " ");
    const afterSpace = this.#last === " " || this.#last === "\n";
    const rest = afterSpace ? collapsed.replace(/^ /, "") : collapsed;
    if (rest !== "") this.addText(rest, look);
  }

  /** Breaks the line in the paragraph. */
  addBreak(): void {
    this.addText("\n", this.#runs.at(-1) ?? {});
  }

  /** Everything so far; nothing may be added after it. */
  finish(): ArticleBlock[] {
    this.endParagraph();
    return withoutEmpty(this.#blocks);
  }

  /** What comes next begins a new paragraph. */
  endParagraph(): void {
    const runs = trimmed(this.#runs);
    if (runs.length > 0) this.#place().push({ kind: "paragraph", runs });
    this.#runs = [];
    this.#last = "\n";
  }

  /** What comes next is in a new list, until `endList`. */
  beginList(ordered: boolean): void {
    this.endParagraph();
    const outer = this.#lists.at(-1);
    if (outer && this.#lists.length >= MAX_LIST_LEVELS) {
      // Its items go on in the list around it, which so ends twice.
      this.#lists.push(outer);
      return;
    }
    // The first item is for what stands in the list before any item.
    const items: ArticleBlock[][] = [[]];
    this.#place().push({ kind: "list", ordered, items });
    this.#lists.push(items);
  }

  /** What comes next is in a new item of the list. */
  beginItem(): void {
    this.endParagraph();
    this.#lists.at(-1)?.push([]);
  }

  /** What comes next stands below the list. */
  endList(): void {
    this.endParagraph();
    this.#lists.pop();
  }

  /** Where the next block goes: the last item of the innermost list, if any. */
  #place(): ArticleBlock[] {
    return this.#lists.at(-1)?.at(-1) ?? this.#blocks;
  }
}
