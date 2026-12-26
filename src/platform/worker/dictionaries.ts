// What the dictionary Worker does for the calls of the page.
import { dictionaryFormat } from "../../core/dictionaries/dictionary-formats.ts";
import type {
  StoredArticle,
  StoredDictionary,
} from "../../core/dictionaries/dictionary-store.ts";
import type { DecoderFor } from "../../core/dictionaries/hunspell/encoding.ts";
import { hunspellForms } from "../../core/dictionaries/hunspell/hunspell-forms.ts";
import { importDictionary } from "../../core/dictionaries/import-dictionary.ts";
import type { PickedFile } from "../../core/file-access.ts";
import { DictionaryPool } from "./dictionary-pool.ts";
import type {
  DictionaryCalls,
  LostFile,
  PoolOpening,
  SentDictionaries,
  SentFile,
  SentImport,
  SentJob,
} from "./dictionary-protocol.ts";
import { fromErrorData, toErrorData } from "./error-data.ts";
import { isCrash } from "./is-crash.ts";
import { readRange } from "./read-range.ts";
import {
  SqliteDictionaryFile,
  writeFailure,
} from "./sqlite-dictionary-file.ts";
import {
  isComplete,
  lookupFailure,
  SqliteDictionary,
} from "./sqlite-dictionary.ts";
import type { SqliteLog } from "./sqlite-log.ts";
import { unpackGzip } from "./unpack-gzip.ts";

/** A sent file as the importers read it. */
const pickedFile = ({ file, name, size }: SentFile): PickedFile => ({
  name,
  size,
  read: (offset, length) => readRange(file, offset, length),
});

/** A file of a Hunspell pair, whose reads reject when it is lost. */
const hunspellFile = (sent: SentFile | LostFile): PickedFile =>
  "file" in sent
    ? pickedFile(sent)
    : {
        name: sent.name,
        size: 0,
        read: () => Promise.reject(fromErrorData(sent.cause)),
      };

const utf8 = new TextDecoder();

/** The decoders for Hunspell files, which can have any encoding. */
const decoderFor: DecoderFor = (label) => {
  try {
    const decoder = new TextDecoder(label);
    return (bytes) => decoder.decode(bytes);
  } catch {
    // The only reason it has to throw is a label that it does not know.
    return null;
  }
};

/** Every dictionary of the pool, and the import that is under way. */
export class Dictionaries {
  readonly #log: SqliteLog;
  #opened: DictionaryPool | null = null;
  /** Those that can be searched, by their ids. */
  readonly #dictionaries = new Map<string, SqliteDictionary>();
  /** The one import that is under way. */
  #running: {
    readonly id: string;
    readonly controller: AbortController;
    readonly ended: Promise<SentImport>;
  } | null = null;

  /** Takes what SQLite logs, to tell the reasons of its errors. */
  constructor(log: SqliteLog) {
    this.#log = log;
  }

  /** The pool, which a call before a successful `open` must not ask for. */
  get #pool(): DictionaryPool {
    if (!this.#opened) throw new Error("The dictionary pool is not open.");
    return this.#opened;
  }

  /**
   * Opens the pool and every dictionary in it, and removes what interrupted
   * imports have left there (DICT-8). A damaged dictionary stays where it is, and
   * the others open all the same.
   */
  async open(opening: PoolOpening): Promise<SentDictionaries> {
    const pool = await DictionaryPool.open(opening, this.#log);
    this.#opened = pool;
    const dictionaries: StoredDictionary[] = [];
    const damaged: SentDictionaries["damaged"][number][] = [];
    for (const id of pool.ids()) {
      try {
        if (isComplete(pool, id, this.#log)) {
          dictionaries.push(this.#read(id));
        } else pool.remove(id);
      } catch (cause) {
        // It says nothing about the file, and nothing works after it.
        if (isCrash(cause)) throw cause;
        damaged.push({ id, cause: toErrorData(this.#log.explain(cause)) });
      }
    }
    return { dictionaries, damaged };
  }

  /** Imports a dictionary, which can be searched once this resolves. */
  async import(
    job: SentJob,
    onProgress: (share: number) => void,
  ): Promise<SentImport> {
    const controller = new AbortController();
    const ended = this.#write(job, controller.signal, onProgress);
    this.#running = { id: job.id, controller, ended };
    try {
      return await ended;
    } finally {
      this.#running = null;
    }
  }

  /**
   * Ends the import of this id and resolves once nothing is left of it. When the
   * cancellation comes too late to end it, the dictionary is removed again
   * (ARCH-23).
   */
  async cancel({ id }: DictionaryCalls["cancel"]["args"]): Promise<void> {
    if (this.#running?.id === id) {
      this.#running.controller.abort();
      // How it ended matters only to the call that imports.
      await this.#running.ended.catch(() => {});
    }
    if (this.#dictionaries.has(id)) await this.remove({ id });
  }

  /**
   * Removes the dictionary with this id, if there is one. The file of the import
   * that runs is none yet: only `cancel` takes it away.
   */
  async remove({ id }: DictionaryCalls["remove"]["args"]): Promise<void> {
    if (this.#running?.id === id) return;
    this.#dictionaries.get(id)?.close();
    this.#dictionaries.delete(id);
    this.#pool.remove(id);
  }

  /** Imports all of a dictionary or leaves nothing of it (DICT-8). */
  async #write(
    { id, format, files, hunspell }: SentJob,
    signal: AbortSignal,
    onProgress: (share: number) => void,
  ): Promise<SentImport> {
    const job = {
      format: dictionaryFormat(format),
      files: files.map(pickedFile),
      forms:
        hunspell &&
        hunspellForms(
          {
            aff: hunspellFile(hunspell.aff),
            dic: hunspellFile(hunspell.dic),
          },
          decoderFor,
        ),
    };
    const pool = this.#pool;
    try {
      await pool.reserve();
    } catch (cause) {
      throw writeFailure(cause, this.#log);
    }
    const target = new SqliteDictionaryFile(pool, id, this.#log);
    const formsFailure = await importDictionary({
      ...job,
      tools: {
        unpackGzip,
        decodeUtf8: (bytes) => utf8.decode(bytes),
        signal,
      },
      target,
      onProgress,
    });
    try {
      return {
        ...this.#read(id),
        ...(formsFailure && { formsFailure: toErrorData(formsFailure) }),
      };
    } catch (cause) {
      const failure = this.#log.explain(cause);
      target.discard();
      throw failure;
    }
  }

  /** Searches one dictionary. */
  async find({
    dictionary,
    by,
    key,
  }: DictionaryCalls["find"]["args"]): Promise<StoredArticle[]> {
    const found = this.#dictionaries.get(dictionary);
    if (!found) throw new Error(`There is no dictionary "${dictionary}".`);
    try {
      return found.find(by, key);
    } catch (cause) {
      throw lookupFailure(cause, this.#log);
    }
  }

  /** Opens a complete dictionary for searching. */
  #read(id: string): StoredDictionary {
    const dictionary = new SqliteDictionary(this.#pool, id);
    this.#dictionaries.set(id, dictionary);
    return dictionary.described;
  }
}
