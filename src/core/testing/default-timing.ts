// What the tests about mapped times of a Subtitle track share.
import type { TrackTiming } from "../subtitles/timing.ts";

/** The timing a track starts with: no correction and no offset (SUB-30). */
export const DEFAULT_TIMING: TrackTiming = { frameRate: null, offsetMs: 0 };
