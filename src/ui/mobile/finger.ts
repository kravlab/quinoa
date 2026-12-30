// What the swipes know of the one finger that they follow.

/** The last part of a move, in ms, that tells how fast the finger is. */
const SPEED_WINDOW_MS = 100;

/** A finger that may swipe. A place along its way is in px, as `Way.at` says. */
export interface Finger {
  /** The id of its pointer. */
  readonly id: number;
  /** Where it landed in the window. */
  readonly x: number;
  readonly y: number;
  /**
   * Where it would be along its way with the element in its place; undefined until
   * it has moved far enough to be a swipe.
   */
  origin?: number;
  /** Where it was along its way in its last moves. */
  trail: { readonly at: number; readonly time: number }[];
}

/** Drops from the trail of a finger what is too old at `now`. */
function trim({ trail }: Finger, now: number): Finger["trail"] {
  return trail.filter(({ time }) => time >= now - SPEED_WINDOW_MS);
}

/** Adds to the trail of a finger that it is `at` this place now. */
export function track(finger: Finger, at: number, now: number): void {
  finger.trail = [...trim(finger, now), { at, time: now }];
}

/**
 * The speed, in px per ms along its way, that a finger lifted at `now` had in its
 * last moves; 0 once it has rested. The time since the last move does not count:
 * the browser tells of the lift later.
 */
export function speedOf(finger: Finger, now: number): number {
  const trail = trim(finger, now);
  const [first, last] = [trail[0], trail.at(-1)];
  if (!first || !last || last.time === first.time) return 0;
  return (last.at - first.at) / (last.time - first.time);
}
