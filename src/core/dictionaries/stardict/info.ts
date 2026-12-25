// The .ifo: what a StarDict dictionary says of itself (DICT-5, DICT-27).
import { ImportFailure, type ImportTools } from "../dictionary-importer.ts";

/** What the importer needs of an .ifo. */
export interface DictionaryInfo {
  readonly bookname: string;
  /** How many entries the .idx has. */
  readonly wordcount: number;
  /** The size of the .idx when it is not packed. */
  readonly idxfilesize: number;
  /** How many synonyms the .syn has, or null when it is not said. */
  readonly synwordcount: number | null;
  /** Whether the offsets in the .idx have 64 bits, not 32. */
  readonly wideOffsets: boolean;
  /**
   * The types that the fields of every article have (`sametypesequence`), or
   * null when each article names its own.
   */
  readonly types: string | null;
  /** Every line, by its key. */
  readonly metadata: Readonly<Record<string, string>>;
}

/**
 * The lines of the form `key=value`, whose value may hold "=" itself. Trimming
 * takes off a byte order mark too. Every other line is skipped, also the one that
 * names the format, which nobody has to have.
 */
function valuesOf(text: string): Map<string, string> {
  return new Map(
    text
      .split(/[\r\n]+/)
      .map((line) => ({ line, at: line.indexOf("=") }))
      .filter(({ at }) => at >= 0)
      .map(({ line, at }) => [
        line.slice(0, at).trim(),
        line.slice(at + 1).trim(),
      ]),
  );
}

/**
 * Reads the text of an .ifo. The version is looked at first: what the rest of
 * another version means is unknown. `onName` is told the bookname before any
 * later line is looked at.
 */
export function parseInfo(
  text: string,
  { onName }: Pick<ImportTools, "onName">,
): DictionaryInfo {
  const values = valuesOf(text);
  const version = values.get("version");
  if (version !== "2.4.2" && version !== "3.0.0") {
    throw new ImportFailure(
      "unsupported-version",
      `The .ifo has version ${version}.`,
    );
  }
  const bookname = values.get("bookname");
  if (!bookname) throw new ImportFailure("damaged", "It has no bookname.");
  onName(bookname);
  const types = values.get("sametypesequence") || null;
  if (types !== null && !/^[a-z]+$/i.test(types)) {
    throw new ImportFailure("damaged", `It has the types "${types}".`);
  }
  return {
    bookname,
    wordcount: countOf(values, "wordcount"),
    idxfilesize: countOf(values, "idxfilesize"),
    synwordcount: values.has("synwordcount")
      ? countOf(values, "synwordcount")
      : null,
    // The line means nothing in version 2.4.2.
    wideOffsets: version === "3.0.0" && values.get("idxoffsetbits") === "64",
    types,
    metadata: Object.fromEntries(values),
  };
}

/** The whole number that the line with this key holds. */
function countOf(values: ReadonlyMap<string, string>, key: string): number {
  const value = values.get(key) ?? "";
  if (!/^\d+$/.test(value)) {
    throw new ImportFailure("damaged", `Its ${key} is "${value}".`);
  }
  return Number(value);
}
