// Which of the picked files becomes Track 1 with a video (OPEN-3, OPEN-15).
import type { PickedFile } from "../file-access.ts";
import { findByBaseName } from "../file-names.ts";
import { srt } from "./srt/srt.ts";

/** A file name without its last extension. */
const baseName = (name: string) => name.slice(0, name.lastIndexOf("."));

/**
 * The SRT file among `files` that has the base name of the video, or null when
 * none has. Case is ignored; of several, the one equal in case wins, otherwise
 * the first by name in code-point order. Only names are looked at, never the
 * content.
 */
export function findSameNameSrt(
  videoName: string,
  files: readonly PickedFile[],
): PickedFile | null {
  return findByBaseName(
    baseName(videoName),
    files.filter(({ name }) => srt.matchesName(name)),
    baseName,
  );
}
