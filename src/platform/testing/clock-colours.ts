// The colours of the clock clip, for the tests of the platform and end to end
// (scripts/old-video-fixtures.ts, which draws it, cannot import from src).

/** The colours of the seconds 0 to 7, as red, green and blue being there or not. */
export const CLOCK_COLOURS = {
  red: "100",
  lime: "010",
  blue: "001",
  yellow: "110",
  magenta: "101",
  cyan: "011",
  white: "111",
  black: "000",
} as const;

export type Colour = keyof typeof CLOCK_COLOURS;
