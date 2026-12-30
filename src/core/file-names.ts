// How files are told apart by name: which extension one has, which one has a
// wanted base name, and the order of names (OPEN-15).

/**
 * Whether the name ends in the extension, in any case. The extension itself is
 * in lower case and starts with its dot.
 */
export const hasExtension = (name: string, extension: string): boolean =>
  name.toLowerCase().endsWith(extension);

/** The code points of a text, one number for each. */
const codePoints = (text: string) =>
  Array.from(text, (character) => character.codePointAt(0)!);

/**
 * Orders two names by their code points, a name before the longer ones that
 * start with it. `<` on strings orders UTF-16 units, which is another order
 * beyond the Basic Multilingual Plane.
 */
export function byCodePoints(one: string, other: string): number {
  const points = codePoints(one);
  const others = codePoints(other);
  const at = points.findIndex((point, index) => point !== others[index]);
  // No difference within `one`: it is `other` or a start of it.
  if (at < 0) return points.length - others.length;
  // -1 stands for the end of `other`, below every code point.
  return points[at]! - (others[at] ?? -1);
}

/**
 * The first of `files` whose base name is `wanted`, or null when none is. Case
 * is ignored; of several, the one equal in case wins, otherwise the first by
 * name in code-point order (OPEN-15).
 */
export function findByBaseName<File extends { readonly name: string }>(
  wanted: string,
  files: readonly File[],
  baseNameOf: (name: string) => string,
): File | null {
  const matches = files.filter(
    ({ name }) => baseNameOf(name).toLowerCase() === wanted.toLowerCase(),
  );
  /** 0 for a base name equal in case, which goes first. */
  const rank = ({ name }: File) => (baseNameOf(name) === wanted ? 0 : 1);
  const [first] = matches.toSorted(
    (one, other) =>
      rank(one) - rank(other) || byCodePoints(one.name, other.name),
  );
  return first ?? null;
}
