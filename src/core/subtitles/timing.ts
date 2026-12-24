// How the times of a Subtitle track become times of the video: a mapping over the
// model, which is never changed (ARCH-14).
import { framesPerSecond, type FrameRateCorrection } from "./frame-rate.ts";

/** What a Subtitle track does to the times of its Cues. */
export interface TrackTiming {
  /** The Frame rate correction, null while it is off. */
  readonly frameRate: {
    readonly source: number;
    readonly target: number;
  } | null;
  /** The Subtitle offset in video time; positive shows Cues later. */
  readonly offsetMs: number;
}

/** The timing a track starts with: no correction and no offset (SUB-30). */
export const DEFAULT_TIMING: TrackTiming = { frameRate: null, offsetMs: 0 };

/** How far one step shifts the Subtitle offset (SUB-31). */
export const OFFSET_STEP_MS = 100;

/** The video time of the time `ms` of the subtitle file (SUB-24). */
export function toVideoTime(ms: number, timing: TrackTiming): number {
  const { frameRate, offsetMs } = timing;
  const corrected = frameRate ? (ms * frameRate.source) / frameRate.target : ms;
  return corrected + offsetMs;
}

/** The timing that a Frame rate correction and a Subtitle offset make. */
export function toTrackTiming(
  { source, target }: FrameRateCorrection,
  offsetMs: number,
): TrackTiming {
  const frameRate =
    source && target
      ? { source: framesPerSecond(source), target: framesPerSecond(target) }
      : null;
  return { frameRate, offsetMs };
}
