// The SRT text that tests make of their Cues. A pure module: Vitest imports it in
// the page and Playwright in Node.

/** A Cue of a test: its start and end in whole milliseconds, and its text. */
export interface SrtCue {
  readonly startMs: number;
  readonly endMs: number;
  readonly text: string;
}

/** A time under a day as SRT writes it: `hh:mm:ss,mmm`. */
const timestamp = (ms: number) =>
  new Date(ms).toISOString().slice(11, 23).replace(".", ",");

/** An SRT text of these Cues, numbered from 1. */
export function srtText(cues: readonly SrtCue[]): string {
  return cues
    .map(
      ({ startMs, endMs, text }, at) =>
        `${at + 1}\n${timestamp(startMs)} --> ${timestamp(endMs)}\n${text}\n`,
    )
    .join("\n");
}
