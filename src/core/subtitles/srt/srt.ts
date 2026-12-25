// SRT, the SubRip subtitle format (SUB-8).
import type { Cue, ParsedSubtitles } from "../model.ts";
import { hasTimingLine, splitBlocks } from "./blocks.ts";
import { renderCue } from "./markup.ts";

/**
 * The Cues in model order (SUB-19), each one once: of those equal in times and
 * styled text, the first in the file stays (SUB-17).
 */
function inModelOrder(cues: readonly Cue[]): Cue[] {
  const seen = new Set<string>();
  // The sort is stable, so equal starts keep file order.
  return cues
    .toSorted((a, b) => a.startMs - b.startMs)
    .filter((cue) => {
      const key = JSON.stringify(cue);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/** The SRT entry of the format registry (ARCH-13). */
export const srt = {
  // Narrow, because the registry knows its formats by this id.
  id: "srt" as const,

  /** Whether the name ends in `.srt` in any case (SUB-9). */
  matchesName(name: string): boolean {
    return name.toLowerCase().endsWith(".srt");
  },

  /** Whether the text holds at least one valid timing line (SUB-9). */
  matchesContent(text: string): boolean {
    return hasTimingLine(text);
  },

  /** Reads any text; it never throws (SUB-8). */
  parse(text: string): ParsedSubtitles {
    const cues: Cue[] = [];
    let count = 0;
    let firstLine = 0;
    for (const block of splitBlocks(text)) {
      const { timing } = block;
      // An end before the start counts, whatever text the block has (SUB-17).
      if (timing === null || timing.endMs < timing.startMs) {
        count += 1;
        firstLine ||= block.firstLine;
        continue;
      }
      const runs = renderCue(block.lines);
      // Without text means nothing but white space, no-break spaces included.
      const blank = runs.every((run) => run.text.trim() === "");
      if (timing.endMs === timing.startMs || blank) continue;
      cues.push({ ...timing, runs });
    }
    return {
      cues: inModelOrder(cues),
      skipped: count === 0 ? null : { count, firstLine },
    };
  },
};
