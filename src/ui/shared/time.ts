// Playback times and Subtitle offsets as text, for every place that shows one.
import { t } from "./messages.ts";

/**
 * A Subtitle offset in seconds with a sign and one to three decimals, as many
 * as it needs, as `+1.3` or `+23.25`. Zero, and what rounds to zero
 * milliseconds, is `+0.0`.
 */
export function formatOffsetSeconds(ms: number): string {
  const millis = Math.round(ms);
  const sign = millis < 0 ? "-" : "+";
  // Of three decimals, up to two zeros at the end say nothing.
  const seconds = (Math.abs(millis) / 1000).toFixed(3).replace(/0{1,2}$/, "");
  return `${sign}${seconds}`;
}

/** A Subtitle offset as `formatOffsetSeconds` gives it, with the unit (SUB-31). */
export function formatOffset(ms: number): string {
  return t("time.offset", {
    seconds: formatOffsetSeconds(ms),
    unit: t("subtitles.offset-unit"),
  });
}

/** A number of minutes or seconds after a larger unit. */
const twoDigits = (value: number) => String(value).padStart(2, "0");

/** `ms` as m:ss, or h:mm:ss from one hour on; null is a time not known. */
export function formatTime(ms: number | null): string {
  if (ms === null) return t("time.unknown");
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const end = twoDigits(seconds % 60);
  return hours > 0
    ? `${hours}:${twoDigits(minutes % 60)}:${end}`
    : `${minutes}:${end}`;
}
