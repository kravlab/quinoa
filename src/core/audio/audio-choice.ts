// Which Audio track a video opens with.
import type { AudioPreference } from "./audio-preference.ts";
import type { AudioTrack } from "./audio-track.ts";

/** The one that the file marks as default, or else the first one. */
const defaultOrFirst = (tracks: readonly AudioTrack[]) =>
  tracks.find(({ isDefault }) => isDefault) ?? tracks.at(0);

/** The one of `tracks` that the Audio preference picks, if it picks any. */
function preferredOf(
  tracks: readonly AudioTrack[],
  { language, name }: AudioPreference,
): AudioTrack | undefined {
  const hasName = (track: AudioTrack) => track.name === name;
  const inLanguage = tracks.filter((track) => track.language === language);
  return (
    inLanguage.find(hasName) ??
    // A missing language is none that two Audio tracks could have in common.
    (language === null ? tracks.find(hasName) : defaultOrFirst(inLanguage))
  );
}

/**
 * The Audio track of `tracks` that a video opens with; null when none of them can
 * be played. It is the first of these that can: the one that is `remembered` for
 * this video by its number, the one of the Audio preference by its language and
 * name, the default or else the first one of its language, and the default or else
 * the first one of all.
 */
export function chooseAudioTrack(
  tracks: readonly AudioTrack[],
  remembered?: number,
  preference?: AudioPreference,
): AudioTrack | null {
  const playable = tracks.filter((track) => track.playable);
  return (
    playable.find(({ number }) => number === remembered) ??
    (preference && preferredOf(playable, preference)) ??
    defaultOrFirst(playable) ??
    null
  );
}
