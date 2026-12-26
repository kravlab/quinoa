// The .dic: the words of a Hunspell dictionary, each with the flags of the affix
// rules it takes.
import { concatenated } from "../stardict/reading.ts";
import type { AffixFile } from "./affix-file.ts";
import { linesOf } from "./affix-lines.ts";
import { DamagedHunspell } from "./damage.ts";
import { withoutMark } from "./encoding.ts";

/** One line of a .dic. */
export interface HunspellEntry {
  readonly word: string;
  readonly flags: readonly string[];
}

const LINE_FEED = 0x0a;

/**
 * Joins chunks that are cut anywhere into pieces of whole lines. No encoding of
 * these files has the byte of a line feed inside a character.
 */
async function* wholeLines(
  chunks: AsyncIterable<Uint8Array>,
): AsyncGenerator<Uint8Array> {
  let held: Uint8Array[] = [];
  for await (const chunk of chunks) {
    const end = chunk.lastIndexOf(LINE_FEED) + 1;
    if (end === 0) {
      held.push(chunk);
      continue;
    }
    yield concatenated([...held, chunk.subarray(0, end)]);
    held = [chunk.subarray(end)];
  }
  yield concatenated(held);
}

/**
 * Where the morphological fields of a line start, or its end: at a tab, or at
 * spaces before two letters and ":". A word can have other spaces.
 */
function endOfEntry(line: string): number {
  let end = line.search(/\t| [a-z]{2}:/i);
  if (end < 0) return line.length;
  while (line[end - 1] === " ") end -= 1;
  return end;
}

/** The word of a line, still with its escapes, and the flags after it. */
function partsOf(line: string): [word: string, flags: string] {
  const entry = line.slice(0, endOfEntry(line));
  // A slash that is the first character or follows "\" belongs to the word.
  const slash = entry.search(/(?<=[^\\])\//);
  return slash < 0
    ? [entry, ""]
    : [entry.slice(0, slash), entry.slice(slash + 1)];
}

/** Hunspell refuses a .dic that says it has this many words or more. */
const TOO_MANY_WORDS = 10_000_000;

/**
 * Checks the first line, which is the number of the lines after it. The number
 * can be wrong, but a file without one is no .dic.
 */
function countOf(line: string): number {
  const count = Number.parseInt(line, 10);
  if (!(count > 0 && count < TOO_MANY_WORDS)) {
    throw new DamagedHunspell(".dic", 1, "it is no number of words.");
  }
  return count;
}

/** Whether Hunspell takes the number of words for so wrong that it refuses. */
const isFarFewer = (lines: number, count: number) =>
  count > 8192 && count > lines * 10;

/**
 * Reads the entries of a .dic, in batches and in the order of the file. Throws
 * DamagedHunspell for what is no .dic.
 */
export async function* readWordList(
  chunks: AsyncIterable<Uint8Array>,
  { decode, decodeFlags, flagsOf }: AffixFile,
): AsyncGenerator<readonly HunspellEntry[]> {
  // The number of words that the first line says, once it was read.
  let count = 0;
  let read = 0;
  for await (const piece of wholeLines(chunks)) {
    const first = count === 0;
    const bytes = first ? withoutMark(piece) : piece;
    const lines = linesOf(decode(bytes));
    // The same lines, for the flags in them.
    const flagLines =
      decodeFlags === decode ? lines : linesOf(decodeFlags(bytes));
    if (first) count = countOf(lines[0]!);
    const entries: HunspellEntry[] = [];
    for (let index = first ? 1 : 0; index < lines.length; index += 1) {
      const [word] = partsOf(lines[index]!);
      if (word === "") continue;
      const [, flags] = partsOf(flagLines[index]!);
      entries.push({
        word: word.replaceAll("\\/", "/"),
        flags: flagsOf(flags),
      });
    }
    read += entries.length;
    yield entries;
  }
  if (isFarFewer(read, count)) {
    throw new DamagedHunspell(
      ".dic",
      1,
      `it says ${count}, not ${read} words.`,
    );
  }
}
