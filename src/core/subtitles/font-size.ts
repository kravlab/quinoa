// The font size of a Subtitle track, in percent of the height of the picture
// (SUB-36, SUB-40).
import type { TrackNumber } from "./track-number.ts";

/** The font sizes that outlive a Playback session (STORE-2). */
export interface FontSizeMemory {
  /** What the place `track` of a new Playback session starts with. */
  initial(track: TrackNumber): number;
  /** Takes the size that the user has just chosen for this track. */
  chosen(track: TrackNumber, percent: number): void;
}

/** What both tracks have until the user changes it. */
export const DEFAULT_FONT_SIZE_PERCENT = 5;

/** The smallest font size. */
export const MIN_FONT_SIZE_PERCENT = 2;

/** The largest font size. */
export const MAX_FONT_SIZE_PERCENT = 10;

/** What lies between two neighbouring font sizes; binary fractions hold it. */
export const FONT_SIZE_STEP_PERCENT = 0.5;

/** The font size nearest to `percent` within the range and the steps. */
export function toFontSize(percent: number): number {
  const stepped =
    Math.round(percent / FONT_SIZE_STEP_PERCENT) * FONT_SIZE_STEP_PERCENT;
  return Math.max(
    MIN_FONT_SIZE_PERCENT,
    Math.min(stepped, MAX_FONT_SIZE_PERCENT),
  );
}
