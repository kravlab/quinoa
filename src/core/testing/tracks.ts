// The two Subtitle tracks, for the tests that run once for each of them.

/** Each track with the one that a change of it must leave alone. */
export const TRACKS = [
  { track: 1, other: 2 },
  { track: 2, other: 1 },
] as const;
