// How SRT text falls into blocks: every timing line starts one (SUB-16).
import { hasText } from "./markup.ts";
import { hasArrow, parseTimingLine, type Timing } from "./timing-line.ts";

/** A timing line and the lines up to the next one. */
export interface Block {
  /** The 1-based line a skip of the block is reported at. */
  readonly firstLine: number;
  /** Null for a block without a valid timing line, which is skipped. */
  readonly timing: Timing | null;
  /** The non-blank lines, trimmed; those of a skipped block are of no use. */
  readonly lines: readonly string[];
}

const LINE_END = /\r\n?|\n/;
const DIGITS = /^\d+$/;

/** The blocks of a text, in file order. */
export function splitBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let open: { firstLine: number; timing: Timing | null } | null = null;
  let lines: string[] = [];
  let preambleLine = 0;

  /**
   * Adds the block of the lines gathered so far, if there is one.
   * `followedByTiming` says that a block starts right after them, so their last
   * line with text may be its number and is then left out.
   */
  function close(followedByTiming: boolean): void {
    // The number of the next block is the last line that shows anything,
    // unless it is the only such line of a Cue.
    const last = lines.findLastIndex(hasText);
    const numbered =
      followedByTiming &&
      DIGITS.test(lines[last] ?? "") &&
      (open === null || lines.findIndex(hasText) < last);
    const kept = numbered ? lines.toSpliced(last, 1) : lines;
    if (open !== null) blocks.push({ ...open, lines: kept });
    // Anything else before the first timing line is one skipped block.
    else if (kept.length > 0) {
      blocks.push({ firstLine: preambleLine, timing: null, lines: kept });
    }
  }

  text.split(LINE_END).forEach((line, index) => {
    const timing = parseTimingLine(line);
    if (timing === null && !hasArrow(line)) {
      if (line.trim() === "") return;
      // Before the first timing line a line of only tags counts as blank; in a
      // Cue it is kept, for its tags apply there.
      if (open === null && !hasText(line)) return;
      if (open === null && lines.length === 0) preambleLine = index + 1;
      lines.push(line.trim());
      return;
    }
    // A broken line inside a skipped block goes on with that block.
    if (timing === null && open !== null && open.timing === null) return;
    close(true);
    open = { firstLine: index + 1, timing };
    lines = [];
  });
  close(false);
  return blocks;
}

/** Whether any line of the text is a valid timing line. */
export function hasTimingLine(text: string): boolean {
  return text.split(LINE_END).some((line) => parseTimingLine(line) !== null);
}
