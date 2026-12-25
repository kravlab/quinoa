// Which picked files make up which StarDict dictionary (DICT-26). Only names are
// looked at, never the content.
import type { PickedFile } from "../../file-access.ts";
import { findByBaseName } from "../../file-names.ts";
import {
  ImportFailure,
  type DictionaryFiles,
  type RecognizedFiles,
} from "../dictionary-importer.ts";

/**
 * The extensions of each kind of file. Of several files of one kind the first
 * extension wins, so one that needs no unpacking goes before a packed one.
 */
const EXTENSIONS = {
  ifo: [".ifo"],
  idx: [".idx", ".idx.gz", ".idx.dz"],
  dict: [".dict", ".dict.dz"],
  syn: [".syn", ".syn.gz", ".syn.dz"],
} as const;

type Kind = keyof typeof EXTENSIONS;

/** Whether the name ends in the extension, in any case. */
const hasExtension = (name: string, extension: string) =>
  name.toLowerCase().endsWith(extension);

/** The extension among those above that the name has, or undefined. */
const extensionOf = (name: string) =>
  Object.values(EXTENSIONS)
    .flat()
    .find((extension) => hasExtension(name, extension));

/** The name without its extension, one of those above. */
const baseNameOf = (name: string) =>
  name.slice(0, name.length - extensionOf(name)!.length);

/** The file of one kind whose base name is `base`, or null for none. */
function findOfKind(
  kind: Kind,
  base: string,
  files: readonly PickedFile[],
): PickedFile | null {
  for (const extension of EXTENSIONS[kind]) {
    const candidates = files.filter(({ name }) =>
      hasExtension(name, extension),
    );
    const found = findByBaseName(base, candidates, baseNameOf);
    if (found) return found;
  }
  return null;
}

/** The files of one dictionary, null for what is missing. */
type FileSet = Readonly<Record<Kind, PickedFile | null>>;

/** The files with the base name `base`, of which `ifo` is known already. */
function filesOf(
  base: string,
  ifo: PickedFile | null,
  files: readonly PickedFile[],
): FileSet {
  return {
    ifo,
    idx: findOfKind("idx", base, files),
    dict: findOfKind("dict", base, files),
    syn: findOfKind("syn", base, files),
  };
}

/** The files of a dictionary that can be read; only the .syn may be missing. */
export interface CompleteSet {
  readonly ifo: PickedFile;
  readonly idx: PickedFile;
  readonly dict: PickedFile;
  readonly syn: PickedFile | null;
}

/**
 * The set of the first .ifo among files that belong together. Throws an
 * ImportFailure when it is not complete.
 */
export function completeSetOf(files: readonly PickedFile[]): CompleteSet {
  const ifo = files.find(({ name }) => hasExtension(name, ".ifo"));
  if (ifo) {
    const { idx, dict, syn } = filesOf(baseNameOf(ifo.name), ifo, files);
    if (idx && dict) return { ifo, idx, dict, syn };
  }
  throw new ImportFailure("incomplete", "It needs an .ifo, .idx and .dict.");
}

/** The same files as every format gives them. */
function dictionaryOf(
  name: string,
  ifo: PickedFile | null,
  files: readonly PickedFile[],
): DictionaryFiles {
  const { idx, dict, syn } = filesOf(name, ifo, files);
  return {
    name,
    files: [ifo, idx, dict, syn].filter((file) => file !== null),
    complete: ifo !== null && idx !== null && dict !== null,
  };
}

/** Sorts a pick into dictionaries, as `DictionaryImporter.recognize` asks. */
export function recognizeSets(files: readonly PickedFile[]): RecognizedFiles {
  const dictionaries: DictionaryFiles[] = [];
  /** The base names that have a dictionary, in lower case. */
  const taken = new Set<string>();
  const own = files.filter(({ name }) => extensionOf(name) !== undefined);
  for (const ifo of own.filter(({ name }) => hasExtension(name, ".ifo"))) {
    const base = baseNameOf(ifo.name);
    taken.add(base.toLowerCase());
    dictionaries.push(dictionaryOf(base, ifo, own));
  }
  for (const base of own.map(({ name }) => baseNameOf(name))) {
    if (taken.has(base.toLowerCase())) continue;
    taken.add(base.toLowerCase());
    dictionaries.push(dictionaryOf(base, null, own));
  }
  /** Where the first file of a dictionary is in the pick. */
  const place = (one: DictionaryFiles) =>
    Math.min(...one.files.map((file) => files.indexOf(file)));
  const used = new Set(dictionaries.flatMap((one) => one.files));
  return {
    // Stable, so two that start with a file they share keep their order.
    dictionaries: dictionaries.toSorted((a, b) => place(a) - place(b)),
    others: files.filter((file) => !used.has(file)),
  };
}
