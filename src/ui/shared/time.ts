// Playback times as text, for every place that shows one.
import { t } from "./messages.ts";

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
