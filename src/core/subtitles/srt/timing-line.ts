// The SRT timing line, `H:M:S,ms --> H:M:S,ms` (SUB-15).

/** The times of a timing line, in integer milliseconds. */
export interface Timing {
  readonly startMs: number;
  readonly endMs: number;
}

const TIME = String.raw`(\d+):(\d+):(\d+)[,.](\d{1,3})`;

/**
 * Only spaces and tabs around the arrow. What follows the end time is free,
 * except a fourth digit of its milliseconds.
 */
const TIMING = new RegExp(
  String.raw`^[ \t]*${TIME}[ \t]*-->[ \t]*${TIME}(?!\d)`,
);

/**
 * A time from its four fields, or null when minutes or seconds pass 59 or the
 * sum is too large to be an exact integer.
 */
function toMilliseconds(fields: readonly string[]): number | null {
  const [hours, minutes, seconds, rest] = fields.map(Number);
  if (minutes > 59 || seconds > 59) return null;
  const ms = hours * 3_600_000 + minutes * 60_000 + seconds * 1000 + rest;
  return Number.isSafeInteger(ms) ? ms : null;
}

/** The times of a valid timing line, or null when the line is not one. */
export function parseTimingLine(line: string): Timing | null {
  const match = TIMING.exec(line);
  if (match === null) return null;
  const startMs = toMilliseconds(match.slice(1, 5));
  const endMs = toMilliseconds(match.slice(5));
  return startMs === null || endMs === null ? null : { startMs, endMs };
}

const ARROW = "-->";

// A short arrow between the end of one time and the start of another. It opens
// with single digits around one colon, so a long line is scanned only once.
const SHORT_ARROW = /\d:\d+(?:[,.]\d+)?[ \t]*->[ \t]*\d+:\d/;

/**
 * Whether a line is meant to give times: a timing line that is not valid is a
 * broken one (SUB-16).
 */
export function hasArrow(line: string): boolean {
  return line.includes(ARROW) || SHORT_ARROW.test(line);
}
