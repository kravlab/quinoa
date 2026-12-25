// The clickable Words of a Cue (POP-1 to POP-5, POP-20).
import type { Cue, StyledRun } from "./model.ts";
import type { TrackNumber } from "./track-number.ts";

/** A clickable Word of a Cue: its text without tags and where it starts in the text of the Cue. */
export interface CueWord {
  readonly text: string;
  readonly start: number;
}

/** A Word that the user clicked, or taps in the mobile UI, with where it stands. */
export interface ClickedWord {
  readonly track: TrackNumber;
  /** The very Cue that the track shows, not a copy: it is known by identity. */
  readonly cue: Cue;
  readonly word: CueWord;
}

/** A stretch of a Cue: a clickable Word, or the text between two (word: null). */
export interface CuePart {
  readonly word: CueWord | null;
  readonly runs: readonly StyledRun[];
}

/** A letter or digit with the combining marks that follow it (POP-20). */
const UNIT = String.raw`[\p{L}\p{N}]\p{M}*`;
/**
 * The apostrophes of DICT-10: apostrophe, right and left single quotation
 * marks, acute accent, grave accent, prime, fullwidth apostrophe. The eighth,
 * U+02BC, is a letter and so part of a Word without being listed.
 */
const APOSTROPHES = String.raw`\u0027\u2019\u2018\u00b4\u0060\u2032\uff07`;
/**
 * The hyphens of DICT-10: hyphen-minus, hyphen, non-breaking hyphen, figure
 * dash, en dash, minus sign, small and fullwidth hyphen-minus. Not the em dash.
 */
const HYPHENS = String.raw`\u002d\u2010\u2011\u2012\u2013\u2212\ufe63\uff0d`;
/** ZWNJ and ZWJ (POP-20). */
const JOIN_CONTROLS = String.raw`\u200c\u200d`;
/** One of these between two letters or digits does not split a Word. */
const JOINER = `[${APOSTROPHES}${HYPHENS}${JOIN_CONTROLS}]`;
/** A Word; a joiner is taken only when a letter or digit follows it (POP-1). */
const WORD = new RegExp(`${UNIT}(?:${JOINER}?${UNIT})*`, "gu");
/** A Word of nothing but digits is not clickable (POP-4, POP-20). */
const ONLY_DIGITS = /^\p{N}+$/u;

/** The text of all runs joined, line breaks as "\n". */
export function cueText(cue: Cue): string {
  return cue.runs.map((run) => run.text).join("");
}

/**
 * The runs of the text from `from` up to `to`, cut where the stretch begins and
 * ends, each piece in the style of its run; none of them is empty.
 */
function sliceRuns(
  runs: readonly StyledRun[],
  from: number,
  to: number,
): StyledRun[] {
  const pieces: StyledRun[] = [];
  let runStart = 0;
  for (const run of runs) {
    const text = run.text.slice(
      Math.max(from - runStart, 0),
      Math.max(to - runStart, 0),
    );
    if (text !== "") pieces.push({ ...run, text });
    runStart += run.text.length;
  }
  return pieces;
}

/** The Cue in order, split into parts; joining the runs of all parts gives the text of the Cue. */
export function splitWords(cue: Cue): readonly CuePart[] {
  const text = cueText(cue);
  const parts: CuePart[] = [];
  let end = 0;
  /** Adds a part unless it is empty, as between two Words with nothing apart. */
  const add = (from: number, to: number, word: CueWord | null): void => {
    if (from < to) parts.push({ word, runs: sliceRuns(cue.runs, from, to) });
  };
  for (const { 0: match, index } of text.matchAll(WORD)) {
    if (ONLY_DIGITS.test(match)) continue;
    add(end, index, null);
    end = index + match.length;
    add(index, end, { text: match, start: index });
  }
  add(end, text.length, null);
  return parts;
}
