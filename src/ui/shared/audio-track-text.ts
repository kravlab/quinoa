// What the user reads for an Audio track, the same wherever one is named.
import type {
  AudioTrack,
  AudioTrackName,
} from "../../core/audio/audio-track.ts";
import { t } from "./messages.ts";

/** The languages are named in the language of the message catalog. */
const languageNames = new Intl.DisplayNames(["en"], { type: "language" });

/** The name of the language of `code`, or `code` itself without one (D9). */
function languageName(code: string): string {
  try {
    // `of` is typed as optional, but it gives an unknown code back.
    return languageNames.of(code) ?? code;
  } catch (error) {
    // It throws for a code that is not well formed.
    if (error instanceof RangeError) return code;
    throw error;
  }
}

/**
 * The language and the name of an Audio track, or the one of them it has; a
 * track with neither is called by its number.
 */
export function audioTrackText({
  number,
  language,
  name,
}: AudioTrackName): string {
  if (language === null) {
    return name ?? t("audio-track.number", { number: String(number) });
  }
  const named = languageName(language);
  return name === null
    ? named
    : t("audio-track.language-and-name", { language: named, name });
}

/** The usual names of the numbers of channels that have one. */
const CHANNEL_NAMES = {
  1: "audio-track.mono",
  2: "audio-track.stereo",
  6: "audio-track.5.1",
  8: "audio-track.7.1",
} as const;

/** What `channels` channels are called. */
function channelsText(channels: number): string {
  return channels in CHANNEL_NAMES
    ? t(CHANNEL_NAMES[channels as keyof typeof CHANNEL_NAMES])
    : t("audio-track.channels", { number: String(channels) });
}

/**
 * The codec of an Audio track, its channels when the file tells them, and that
 * the browser cannot play it when that is so.
 */
export function audioTrackDetails({
  codec,
  channels,
  playable,
}: AudioTrack): string {
  const details =
    channels === null
      ? codec
      : t("audio-track.codec-and-channels", {
          codec,
          channels: channelsText(channels),
        });
  return playable ? details : t("audio-track.not-supported", { details });
}
