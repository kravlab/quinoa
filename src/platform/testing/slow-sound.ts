// An AVI whose header tells a wrong scale of its sound, as some writers do: the pieces of
// the sound are then due minutes apart, while the picture is as it should be.
import type { LocalFile } from "../local-file.ts";
import { editedOldVideo } from "./video-files.ts";

/** Seconds that the header of the file tells, which are those of the picture. */
export const SLOW_SOUND_SECONDS = 2;

/** Where the header of a stream has what its sound is counted in, behind its kind. */
const SCALE_AT = 20;
const RATE_AT = 24;
const LENGTH_AT = 32;
const SAMPLE_SIZE_AT = 44;

/** The clip with a second for each byte of its sound: a piece has more than 150 bytes. */
export function videoWithSlowSound(): Promise<LocalFile> {
  return editedOldVideo("mpeg4-pcm-mulaw.avi", (bytes) => {
    const sound = new TextDecoder("latin1").decode(bytes).indexOf("auds");
    const view = new DataView(bytes.buffer, sound);
    view.setUint32(SCALE_AT, view.getUint32(RATE_AT, true), true);
    view.setUint32(LENGTH_AT, SLOW_SOUND_SECONDS, true);
    view.setUint32(SAMPLE_SIZE_AT, 0, true);
  });
}
