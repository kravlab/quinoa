// The playback speeds a user can choose (PLAY-4).

/** The only speeds there are, slowest first; the Speed menu lists them (PLAY-12). */
export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

/** One of the speeds; 1 is the normal one. */
export type Speed = (typeof SPEEDS)[number];

/**
 * The speed `steps` places faster than `speed`, or slower for a negative
 * number. It stops at the slowest and the fastest one (PLAY-22).
 */
export function stepSpeed(speed: Speed, steps: number): Speed {
  const place = SPEEDS.indexOf(speed) + steps;
  return SPEEDS[Math.max(0, Math.min(place, SPEEDS.length - 1))];
}
