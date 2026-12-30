// StarDict dictionaries as the user picks them, several of which fit in one pick.
import type { PickedFile } from "../file-access.ts";
import { starDictFiles, type StarDictContents } from "./stardict-files.ts";

/** The files of `starDictFiles` with `base` as the base name of each. */
export const dictionaryFiles = (
  base: string,
  contents?: StarDictContents,
): PickedFile[] =>
  starDictFiles(contents).map((file) => ({
    name: file.name.replace("small", base),
    size: file.size,
    read: (offset, length) => file.read(offset, length),
  }));

/**
 * What the row of a dictionary has besides its id and name once it is imported and
 * nothing has been changed or found damaged, and nothing is wrong with its forms.
 */
export const IMPORTED = {
  state: "imported",
  enabled: true,
  damaged: null,
  withoutForms: null,
} as const;

/** The files of a small dictionary that names itself `bookname`. */
export const dictionaryNamed = (base: string, bookname: string): PickedFile[] =>
  dictionaryFiles(base, { ifo: { bookname } });
