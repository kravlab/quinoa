// The format-neutral subtitle model that every parser produces (ARCH-12).

/**
 * A stretch of a Cue's text in one style; a line break is "\n". Font and
 * position can be added later as further properties that a run can lack,
 * without changing these.
 */
export interface StyledRun {
  readonly text: string;
  readonly italic: boolean;
  readonly bold: boolean;
  readonly underline: boolean;
  /** Lower-case `#rrggbb`, or null for the default colour. */
  readonly colour: string | null;
}

/** One timed entry of a Subtitle track, in integer milliseconds. */
export interface Cue {
  readonly startMs: number;
  readonly endMs: number;
  readonly runs: readonly StyledRun[];
}

/** What a parser makes of a subtitle file. */
export interface ParsedSubtitles {
  /** In model order, the only order of the Cues (SUB-19). */
  readonly cues: readonly Cue[];
  /**
   * The blocks left out as broken (SUB-18), null when there is none;
   * `firstLine` is the 1-based line of the first one.
   */
  readonly skipped: {
    readonly count: number;
    readonly firstLine: number;
  } | null;
}
