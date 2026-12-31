// What a user typed, read as a value; null for what is not one.

/** A number without a sign, with a point or a comma: `23`, `23.`, `23,5`, `.5`. */
const DECIMAL = String.raw`(?:\d+(?:[.,]\d*)?|[.,]\d+)`;

/**
 * A Subtitle offset: the sign, up to two whole numbers that each end in a colon,
 * and the seconds.
 */
const OFFSET = new RegExp(`^([+-])?((?:\\d+:){0,2})(${DECIMAL})$`);

/** A percent: the sign and the number. */
const PERCENT = new RegExp(`^[+-]?${DECIMAL}$`);

/**
 * The milliseconds that the decimals of a second are, rounded half up. Read from
 * the digits, as a binary fraction holds 0.0005 only nearly.
 */
const toMillis = (decimals: string) =>
  Math.round(Number(decimals.padEnd(4, "0").slice(0, 4)) / 10);

/**
 * A Subtitle offset typed in seconds, m:ss or h:mm:ss, in whole milliseconds,
 * rounded half away from zero. Each part after a colon is below 60; the sign
 * holds for the whole value.
 */
export function parseOffset(text: string): number | null {
  const [, sign, larger = "", seconds] = OFFSET.exec(text.trim()) ?? [];
  if (seconds === undefined) return null;
  const [wholeSeconds = "", decimals = ""] = seconds.split(/[.,]/);
  // What stands after the last colon is empty.
  const parts = [...larger.split(":").slice(0, -1), wholeSeconds].map(Number);
  if (parts.slice(1).some((part) => part >= 60)) return null;
  const whole = parts.reduce((total, part) => total * 60 + part, 0);
  const ms = whole * 1000 + toMillis(decimals);
  // Above this a step of 1 ms is lost.
  if (!Number.isSafeInteger(ms)) return null;
  // No -0.
  return sign === "-" && ms > 0 ? -ms : ms;
}

/** A typed percent, with the sign it may have, as it is: nothing is clamped. */
export function parsePercent(text: string): number | null {
  const percent = text.trim();
  return PERCENT.test(percent) ? Number(percent.replace(",", ".")) : null;
}
