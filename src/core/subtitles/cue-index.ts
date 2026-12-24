// Finds the Active Cues of a Subtitle track at a time of the video (SUB-25, SUB-26).
import type { Cue } from "./model.ts";
import { toVideoTime, type TrackTiming } from "./timing.ts";

/** Looks up Cues by time. */
export interface CueIndex {
  /** The Cues active at the video time `timeMs`, in model order. */
  activeAt(timeMs: number, timing: TrackTiming): readonly Cue[];
}

/** Indexes `cues`, which are in model order; the index holds for every timing. */
export function createCueIndex(cues: readonly Cue[]): CueIndex {
  // The latest end among each Cue and those before it, in file time: the mapping
  // keeps the order of times, so it can be applied at lookup.
  let latestEndMs = -Infinity;
  const latestEndsMs = cues.map(
    (cue) => (latestEndMs = Math.max(latestEndMs, cue.endMs)),
  );

  return {
    activeAt(timeMs, timing) {
      // Binary search for the number of Cues that have started: the mapping
      // keeps the order of the starts.
      let low = 0;
      let high = cues.length;
      while (low < high) {
        const middle = (low + high) >>> 1;
        if (toVideoTime(cues[middle]!.startMs, timing) <= timeMs) {
          low = middle + 1;
        } else {
          high = middle;
        }
      }
      // Backwards, until no earlier Cue can still be running.
      const active: Cue[] = [];
      for (
        let i = low - 1;
        i >= 0 && toVideoTime(latestEndsMs[i]!, timing) > timeMs;
        i -= 1
      ) {
        const cue = cues[i]!;
        if (toVideoTime(cue.endMs, timing) > timeMs) active.push(cue);
      }
      return active.reverse();
    },
  };
}
