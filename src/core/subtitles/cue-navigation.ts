// Where Cue navigation seeks to among the Cues of a Subtitle track (PLAY-7).
import type { Cue } from "./model.ts";
import { toVideoTime, type TrackTiming } from "./timing.ts";

/** A move of Cue navigation. */
export type CueMove = "previous" | "start-of-current" | "next";

/** When a Cue starts and ends in the video, in ms. */
interface Times {
  readonly startMs: number;
  readonly endMs: number;
}

/**
 * The Cue that "previous" and "start of the current Cue" go from: the last
 * Active Cue in model order, or else the one that ended last.
 */
function referenceCue(times: readonly Times[], timeMs: number) {
  let active: Times | undefined;
  let ended: Times | undefined;
  for (const cue of times) {
    if (cue.startMs <= timeMs && timeMs < cue.endMs) active = cue;
    else if (cue.endMs <= timeMs && cue.endMs >= (ended?.endMs ?? -Infinity)) {
      ended = cue;
    }
  }
  return active ?? ended;
}

/** The Cue a move goes to; undefined when it has none. */
function targetCue(
  move: CueMove,
  times: readonly Times[],
  timeMs: number,
  durationMs: number | null,
) {
  if (move === "next") {
    const next = times.find(({ startMs }) => startMs > timeMs);
    // A Cue past the end of the video does not come up (SUB-38).
    return next && next.startMs < (durationMs ?? Infinity) ? next : undefined;
  }
  const reference = referenceCue(times, timeMs);
  if (move === "start-of-current" || !reference) return reference;
  // It starts before the reference Cue does even at the time sought for it, so
  // that repeated moves always go back among Cues that start together.
  return times
    .slice(0, times.indexOf(reference))
    .findLast(({ startMs }) => startMs + 1 < reference.startMs);
}

/**
 * The video time in ms that a move seeks to, from `timeMs` among `cues`, which
 * are in model order; null when the move does nothing.
 */
export function cueSeekTarget(
  move: CueMove,
  cues: readonly Cue[],
  timing: TrackTiming,
  timeMs: number,
  durationMs: number | null,
): number | null {
  // Every move skips the Cues that the offset has moved to before the video.
  const times = cues
    .map(({ startMs, endMs }) => ({
      startMs: toVideoTime(startMs, timing),
      endMs: toVideoTime(endMs, timing),
    }))
    .filter(({ endMs }) => endMs > 0);
  const cue = targetCue(move, times, timeMs, durationMs);
  // 1 ms in, so that a round trip through seconds cannot land before the Cue.
  return cue ? cue.startMs + 1 : null;
}
