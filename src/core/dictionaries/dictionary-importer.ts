// The seam of SEAM-6: how the files of any dictionary format become articles that
// one shared writer can store (DICT-4).
import type { PickedFile } from "../file-access.ts";
import type { UnpackGzip } from "./gzip.ts";

/**
 * Why a dictionary was not imported (DICT-8): a file of the set is missing, the
 * files are damaged, their version is not supported (DICT-27), a file can no
 * longer be read, or the storage became full.
 */
export type ImportFailureReason =
  | "incomplete"
  | "damaged"
  | "unsupported-version"
  | "unreadable"
  | "storage-full";

/** An import that failed; a cancelled one rejects with the signal's reason. */
export class ImportFailure extends Error {
  readonly reason: ImportFailureReason;
  /**
   * The name the dictionary gives itself, if it was read before the failure: it
   * names the dictionary to the user then (ERR-16).
   */
  readonly dictionaryName?: string;

  /** `detail` and `options.cause` only reach the log. */
  constructor(
    reason: ImportFailureReason,
    detail: string,
    options?: ErrorOptions,
  ) {
    super(`The dictionary was not imported (${reason}): ${detail}`, options);
    this.name = "ImportFailure";
    this.reason = reason;
  }
}

/** The picked files of one dictionary (DICT-26). */
export interface DictionaryFiles {
  /** Their base name, shown until the dictionary's own name is known. */
  readonly name: string;
  readonly files: readonly PickedFile[];
  /** False when a file is missing without which the import must fail. */
  readonly complete: boolean;
}

/** What an importer sees in a pick. */
export interface RecognizedFiles {
  /** In the order of the pick, by the first file of each. */
  readonly dictionaries: readonly DictionaryFiles[];
  /** The files that no dictionary uses, in the order of the pick. */
  readonly others: readonly PickedFile[];
}

/** One article with everything that leads to it. */
export interface ImportedArticle {
  /** As the dictionary writes it, not normalized. */
  readonly headword: string;
  /** Other words for the same article, as the dictionary writes them. */
  readonly synonyms: readonly string[];
  /** What `body` holds, in the terms of the format. */
  readonly contentType: string;
  /** Unpacked. It may share its buffer with other articles: never change it. */
  readonly body: Uint8Array;
}

/** A dictionary whose files were found good so far. */
export interface OpenedDictionary {
  /** The name the dictionary gives itself. */
  readonly name: string;
  /** What else it says of itself, by the keys of the format. */
  readonly metadata: Readonly<Record<string, string>>;
  /**
   * Reads every article, in batches and in no order that matters; to be called
   * once. Rejects as `open` does, so nothing given before may be kept then.
   */
  articles(): AsyncIterable<readonly ImportedArticle[]>;
}

/** What an importer needs from outside to read files. */
export interface ImportTools {
  readonly unpackGzip: UnpackGzip;
  /** Never fails: what is invalid becomes U+FFFD. */
  decodeUtf8(bytes: Uint8Array): string;
  /** Cancels the import at the next chunk of a file (ARCH-23). */
  readonly signal: AbortSignal;
  /**
   * Told how many bytes were just read from a picked file. All calls of an
   * import that succeeds add up to the sizes of the files it uses.
   */
  onRead(bytes: number): void;
  /**
   * Told the name the dictionary gives itself as soon as it is read, which is
   * before `open` ends and also when `open` then fails. Never for files whose
   * meaning is unknown, as those of an unsupported version.
   */
  onName(name: string): void;
}

/** One dictionary format. */
export interface DictionaryImporter {
  /** The name of the format, which an imported dictionary keeps. */
  readonly format: string;
  /** Sorts a pick into dictionaries by the names alone, without reading. */
  recognize(files: readonly PickedFile[]): RecognizedFiles;
  /**
   * Checks the files of one dictionary and reads all but the articles. Rejects
   * with ImportFailure, or with `tools.signal.reason` once the signal fired.
   */
  open(
    files: readonly PickedFile[],
    tools: ImportTools,
  ): Promise<OpenedDictionary>;
}
