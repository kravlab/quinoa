// What the SRT markup tests expect and read, through the public parser.
import type { StyledRun } from "../../model.ts";
import { srt } from "../srt.ts";

/** A run in the default style, but for what `style` sets. */
export const run = (
  text: string,
  style: Partial<Omit<StyledRun, "text">> = {},
): StyledRun => ({
  text,
  italic: false,
  bold: false,
  underline: false,
  colour: null,
  ...style,
});

/** The runs of every Cue of a file whose Cues have these text lines. */
export const cuesOf = (...cues: string[][]) =>
  srt
    .parse(
      cues
        .map((lines, at) => [`0:0:${at},0 --> 0:0:${at + 1},0`, ...lines])
        .flat()
        .join("\n"),
    )
    .cues.map((cue) => cue.runs);

/** The runs of a Cue with these text lines. */
export const runsOf = (...lines: string[]) => cuesOf(lines)[0] ?? [];
