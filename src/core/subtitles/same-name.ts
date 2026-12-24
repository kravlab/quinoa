// Which of the picked files becomes Track 1 with a video (OPEN-3, OPEN-15).
import type { PickedFile } from "../file-access.ts";
import { srt } from "./srt/srt.ts";

/** A file name without its last extension. */
const baseName = (name: string) => name.slice(0, name.lastIndexOf("."));

/** The code points of a text, one number for each. */
const codePoints = (text: string) =>
  Array.from(text, (character) => character.codePointAt(0)!);

/**
 * Orders two names by their code points. `<` on strings orders UTF-16 units,
 * which is another order beyond the Basic Multilingual Plane.
 */
function byCodePoints(one: string, other: string): number {
  const points = codePoints(one);
  const others = codePoints(other);
  const at = points.findIndex((point, index) => point !== others[index]);
  // Names that match differ only in case, so neither is the start of another.
  return at < 0 ? 0 : points[at]! - others[at]!;
}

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
  const wanted = baseName(videoName);
  const matches = files.filter(
    ({ name }) =>
      srt.matchesName(name) &&
      baseName(name).toLowerCase() === wanted.toLowerCase(),
  );
  /** 0 for a base name equal in case, which goes first. */
  const rank = ({ name }: PickedFile) => (baseName(name) === wanted ? 0 : 1);
  const [first] = matches.toSorted(
    (one, other) =>
      rank(one) - rank(other) || byCodePoints(one.name, other.name),
  );
  return first ?? null;
}
