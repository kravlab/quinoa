// The DictionaryStore of the app: a dedicated Worker, in which SQLite keeps every
// dictionary in one pool of files (ARCH-24, DICT-1).
import { ImportFailure } from "../core/dictionaries/dictionary-importer.ts";
import {
  LookupFailure,
  type DictionaryStore,
  type ImportedDictionary,
  type ImportJob,
  type ImportOptions,
  type StoredArticle,
  type StoredDictionaries,
} from "../core/dictionaries/dictionary-store.ts";
import type { PickedFile } from "../core/file-access.ts";
import { untilAborted } from "../core/until-aborted.ts";
import { DictionaryWorkerClient } from "./dictionary-worker-client.ts";
import { LocalFile } from "./local-file.ts";
import { UnreadableFile } from "./unreadable-file.ts";
import {
  HANDOVER_MS,
  type LostFile,
  type PoolPlace,
  type SentFile,
} from "./worker/dictionary-protocol.ts";
import { fromErrorData, toErrorData } from "./worker/error-data.ts";

/** What the store needs from the app, and where its pool is. */
export interface WorkerDictionaryStoreOptions extends Partial<PoolPlace> {
  /**
   * Told every error in the Worker that belongs to no call, once each and with
   * the stack it had there (ERR-14).
   */
  onUncaughtError(cause: Error): void;
}

/** What the Worker needs of a picked file to read it. */
function sentFile(picked: PickedFile): SentFile {
  // There is no File the Worker could read.
  if (picked instanceof UnreadableFile) {
    const { name, cause } = picked;
    throw new ImportFailure("unreadable", `${name} is gone.`, { cause });
  }
  // Only a mistake in wiring the app brings any other PickedFile here.
  if (!(picked instanceof LocalFile)) {
    throw new TypeError("The dictionary Worker reads only a LocalFile.");
  }
  const { file, name, size } = picked;
  return { file, name, size };
}

/**
 * What the Worker needs of a file of a Hunspell pair. One without a File must not
 * fail the import, so that the Worker is told why it cannot be read (DICT-24).
 */
function sentHunspellFile(picked: PickedFile): SentFile | LostFile {
  return picked instanceof UnreadableFile
    ? { name: picked.name, cause: toErrorData(picked.cause) }
    : sentFile(picked);
}

/** Whether a call ended because the tab is gone that did the work (DICT-2). */
const isLoss = (cause: unknown): boolean =>
  cause instanceof LookupFailure && cause.reason === "owner-lost";

/** Keeps the dictionaries in a pool of the origin private file system. */
export class WorkerDictionaryStore implements DictionaryStore {
  readonly #place: PoolPlace;
  readonly #onUncaughtError: (cause: Error) => void;
  #client: DictionaryWorkerClient | null = null;
  /**
   * The ids of the imports that failed here because the Worker had ended. They may
   * be complete in the pool, when only the news of it got lost.
   */
  readonly #unfinished = new Set<string>();
  /** The ids of the imports of which this page has not seen the end. */
  readonly #importing = new Set<string>();

  /** Starts nothing yet: `open` does, and tells when that fails. */
  constructor({
    poolName = "quinoa-dictionaries",
    directory = "/dictionaries",
    onUncaughtError,
  }: WorkerDictionaryStoreOptions) {
    this.#place = { poolName, directory };
    this.#onUncaughtError = onUncaughtError;
  }

  /**
   * Starts a Worker, which opens the pool or finds that of another tab that has it
   * open (DICT-2). The files are waited for only when the Worker of an earlier call
   * or of another tab had them, as it frees them a moment after its end.
   */
  async open(
    onCrash: (cause: LookupFailure) => void = () => {},
  ): Promise<StoredDictionaries> {
    const waitMs = this.#client ? HANDOVER_MS : 0;
    const client = new DictionaryWorkerClient(this.#onUncaughtError);
    this.#client = client;
    const { dictionaries, damaged } = await client
      .call("open", {
        ...this.#place,
        waitMs,
        // Those of the second set are about to fail, when `onCrash` opens it again.
        unfinished: [...this.#unfinished, ...this.#importing],
      })
      .catch((cause) => {
        // A Worker without its pool is of no use to a later call either.
        client.end(
          new LookupFailure("crashed", "The pool did not open.", { cause }),
        );
        throw cause;
      });
    client.onCrash = onCrash;
    this.#unfinished.clear();
    return {
      dictionaries,
      damaged: damaged.map(({ id, cause }) => ({
        id,
        cause: fromErrorData(cause),
      })),
    };
  }

  /** Imports in the Worker. */
  async import(
    { id, format, files, hunspell }: ImportJob,
    { signal, onProgress }: ImportOptions,
  ): Promise<ImportedDictionary> {
    signal.throwIfAborted();
    const client = this.#started();
    const job = {
      id,
      format,
      files: files.map(sentFile),
      hunspell: hunspell && {
        aff: sentHunspellFile(hunspell.aff),
        dic: sentHunspellFile(hunspell.dic),
      },
    };
    /** Resolves once the Worker has nothing left of a cancelled import. */
    let cancelled: Promise<void> | null = null;
    /**
     * Cancels the import in the Worker. A failure of that is only reported: the
     * caller gets the reason of the signal in any case (ARCH-23). The loss of the
     * owner is none, as it ends the import as well (DICT-2).
     */
    const cancel = () => {
      cancelled = client.call("cancel", { id }).catch((cause) => {
        if (!isLoss(cause)) this.#onUncaughtError(cause);
      });
    };
    signal.addEventListener("abort", cancel, { once: true });
    this.#importing.add(id);
    try {
      const { formsFailure, ...stored } = await client.call(
        "import",
        job,
        onProgress,
      );
      return {
        ...stored,
        ...(formsFailure && { formsFailure: fromErrorData(formsFailure) }),
      };
    } finally {
      signal.removeEventListener("abort", cancel);
      if (cancelled) await cancelled;
      this.#importing.delete(id);
      // Never after a success, which arrives while the Worker lives.
      if (client.hasEnded) this.#unfinished.add(id);
      if (cancelled) signal.throwIfAborted();
    }
  }

  /** Searches in the Worker, which goes on unheeded after a cancellation. */
  async find(
    dictionary: string,
    by: "primary" | "secondary",
    key: string,
    signal: AbortSignal,
  ): Promise<readonly StoredArticle[]> {
    signal.throwIfAborted();
    const ended = this.#started().call("find", { dictionary, by, key });
    return untilAborted(ended, signal);
  }

  /**
   * Removes in the Worker. An import that still runs here can have ended there,
   * so that only this page knows that there is nothing to remove yet.
   */
  async remove(id: string): Promise<void> {
    const client = this.#started();
    if (this.#importing.has(id) && !client.hasEnded) return;
    return client.call("remove", { id });
  }

  /**
   * Stops the Worker, which frees the pool a moment later. The app never needs
   * it, as leaving the page does the same; a test does.
   */
  close(): void {
    this.#client?.end(new Error("The dictionary store is closed."));
  }

  /** The Worker, which `open` has started. */
  #started(): DictionaryWorkerClient {
    if (!this.#client) throw new Error("The dictionary store is not open.");
    return this.#client;
  }
}
