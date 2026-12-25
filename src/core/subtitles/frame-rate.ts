// The frame rates that Frame rate correction is made of (SUB-28, SUB-30).

/** The frame rates the user picks from, in the order of the lists. */
export const FRAME_RATES = [
  "23.976",
  "24",
  "25",
  "29.97",
  "30",
  "50",
  "59.94",
  "60",
] as const;

/** The name of one frame rate, as the lists show it. */
export type FrameRate = (typeof FRAME_RATES)[number];

/** The names round 24000/1001, 30000/1001 and 60000/1001. */
const FRAMES_PER_SECOND: Readonly<Record<FrameRate, number>> = {
  "23.976": 24_000 / 1001,
  "24": 24,
  "25": 25,
  "29.97": 30_000 / 1001,
  "30": 30,
  "50": 50,
  "59.94": 60_000 / 1001,
  "60": 60,
};

/** The exact frames per second of the frame rate of this name. */
export function framesPerSecond(fps: FrameRate): number {
  return FRAMES_PER_SECOND[fps];
}

/** Which of the two frame rates of a correction. */
export type FrameRateSide = "source" | "target";

/** The Frame rate correction of a track as picked; null is "Not set". */
export interface FrameRateCorrection {
  readonly source: FrameRate | null;
  readonly target: FrameRate | null;
}

/** Neither frame rate set, so the correction is off (SUB-30). */
export const DEFAULT_FRAME_RATES: FrameRateCorrection = {
  source: null,
  target: null,
};
