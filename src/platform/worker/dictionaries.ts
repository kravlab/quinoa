// What the dictionary Worker does for the calls of the page.
import {
  dictionaryFormat,
  otherImportsOf,
} from "../../core/dictionaries/dictionary-formats.ts";
import {
  LookupFailure,
  type StoredArticle,
  type StoredDictionary,
} from "../../core/dictionaries/dictionary-store.ts";
import type { DecoderFor } from "../../core/dictionaries/hunspell/encoding.ts";
import { hunspellForms } from "../../core/dictionaries/hunspell/hunspell-forms.ts";
import { importDictionary } from "../../core/dictionaries/import-dictionary.ts";
import type { PickedFile } from "../../core/file-access.ts";
import { DictionaryPool } from "./dictionary-pool.ts";
import type {
  DictionaryCalls,
  LostFile,
  PoolPlace,
  SentDictionaries,
  SentFile,
  SentImport,
  SentJob,
  StoreOpening,
} from "./dictionary-protocol.ts";
import { fromErrorData, toErrorData, type ErrorData } from "./error-data.ts";
import { isCrash } from "./is-crash.ts";
import { pause } from "./pause.ts";
import { PendingImports } from "./pending-imports.ts";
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
import { textDecoderOf } from "./text-decoder.ts";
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
  const decoder = textDecoderOf(label);
  return decoder && ((bytes) => decoder.decode(bytes));
};

/** Every dictionary of the pool, and the imports that have not ended. */
export class Dictionaries {
  readonly #log: SqliteLog;
  #opened: DictionaryPool | null = null;
  /** Those that can be searched, by their ids. */
  readonly #dictionaries = new Map<string, SqliteDictionary>();
  /** Why those cannot be opened that are damaged, by their ids (DICT-20). */
  readonly #damaged = new Map<string, ErrorData>();
  readonly #imports = new PendingImports();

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
   * Gives what the pool holds now. The first call opens the pool; a later one, of
   * another tab, reads nothing of it, as a file without the mark of a complete
   * import can be one of an import that runs (DICT-2).
   */
  async open(opening: StoreOpening): Promise<SentDictionaries> {
    if (!this.#opened) await this.#openAll(opening);
    for (const id of opening.unfinished) await this.remove({ id });
    return this.list({ endedImports: [] });
  }

  /**
   * Gives what the pool holds now, without the imports that have not ended, but waits
   * for the end of those in `endedImports`.
   */
  async list({
    endedImports,
  }: DictionaryCalls["list"]["args"]): Promise<SentDictionaries> {
    await this.#imports.untilEnded(endedImports);
    return {
      dictionaries: this.#described(),
      damaged: Array.from(this.#damaged, ([id, cause]) => ({ id, cause })),
    };
  }

  /**
   * Opens the pool and every dictionary in it, and removes what interrupted
   * imports have left there (DICT-8). A damaged dictionary stays where it is, and
   * the others open all the same.
   */
  async #openAll(place: PoolPlace): Promise<void> {
    const pool = await DictionaryPool.open(place, this.#log);
    this.#opened = pool;
    for (const id of pool.ids()) {
      try {
        if (isComplete(pool, id, this.#log)) this.#read(id);
        else pool.remove(id);
      } catch (cause) {
        this.#markDamaged(id, cause);
      }
    }
  }

  /** Keeps why the dictionary with this id cannot be opened; throws a crash. */
  #markDamaged(id: string, cause: unknown): void {
    // It says nothing about the file, and nothing works after it.
    if (isCrash(cause)) throw cause;
    this.#damaged.set(id, toErrorData(this.#log.explain(cause)));
  }

  /**
   * Imports a dictionary, which can be searched once this resolves, after the
   * imports that were asked for before.
   */
  async import(
    job: SentJob,
    onProgress: (share: number) => void,
  ): Promise<SentImport> {
    return this.#imports.run(job.id, (signal) =>
      this.#write(job, signal, onProgress),
    );
  }

  /**
   * Ends the import of this id and resolves once nothing is left of it. When the
   * cancellation comes too late to end it, the dictionary is removed again
   * (ARCH-23).
   */
  async cancel({ id }: DictionaryCalls["cancel"]["args"]): Promise<void> {
    await this.#imports.cancel(id);
    if (this.#dictionaries.has(id)) await this.remove({ id });
  }

  /**
   * Removes the dictionary with this id, if there is one. The file of an import
   * that has not ended is none yet: only `cancel` takes it away.
   */
  async remove({ id }: DictionaryCalls["remove"]["args"]): Promise<void> {
    if (this.#imports.has(id)) return;
    const searched = this.#dictionaries.get(id);
    // The pool gives no promise for the deletion of a file that is open.
    searched?.close();
    this.#dictionaries.delete(id);
    try {
      this.#pool.remove(id);
    } catch (cause) {
      if (isCrash(cause)) throw cause;
      // A later step of the deletion fails once the pool has forgotten the file:
      // opening it would make a new, empty one.
      if (!this.#pool.ids().includes(id)) this.#damaged.delete(id);
      else if (searched) this.#readAgain(id);
      throw cause;
    }
    this.#damaged.delete(id);
  }

  /** Opens again a dictionary that stays in the pool, or marks it as damaged. */
  #readAgain(id: string): void {
    try {
      this.#read(id);
    } catch (cause) {
      this.#markDamaged(id, cause);
    }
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
        pause,
      },
      target,
      onProgress,
    });
    try {
      const imported = this.#read(id);
      return {
        ...imported,
        // Still in the turn of this import, so that of two tabs that import one
        // dictionary only the later one is told of the other (DICT-31).
        otherImports: otherImportsOf(imported, this.#described()),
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
    // Another tab may have removed or replaced it (POP-13).
    if (!found) {
      throw new LookupFailure(
        "missing",
        `There is no dictionary "${dictionary}".`,
      );
    }
    try {
      return found.find(by, key);
    } catch (cause) {
      throw lookupFailure(cause, this.#log);
    }
  }

  /** What the dictionaries that can be searched say of themselves. */
  #described(): StoredDictionary[] {
    return Array.from(
      this.#dictionaries.values(),
      ({ described }) => described,
    );
  }

  /** Opens a complete dictionary for searching. */
  #read(id: string): StoredDictionary {
    const dictionary = new SqliteDictionary(this.#pool, id);
    this.#dictionaries.set(id, dictionary);
    return dictionary.described;
  }
}
