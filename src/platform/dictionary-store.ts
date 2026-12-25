// The DictionaryStore of the app: a dedicated Worker, in which SQLite keeps every
// dictionary in one pool of files (ARCH-24, DICT-1).
import { ImportFailure } from "../core/dictionaries/dictionary-importer.ts";
import type {
  DictionaryStore,
  ImportJob,
  ImportOptions,
  StoredArticle,
  StoredDictionary,
} from "../core/dictionaries/dictionary-store.ts";
import type { PickedFile } from "../core/file-access.ts";
import { DictionaryWorkerClient } from "./dictionary-worker-client.ts";
import { LocalFile } from "./local-file.ts";
import { UnreadableFile } from "./unreadable-file.ts";
import type { PoolPlace, SentFile } from "./worker/dictionary-protocol.ts";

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

/** Keeps the dictionaries in a pool of the origin private file system. */
export class WorkerDictionaryStore implements DictionaryStore {
  readonly #place: PoolPlace;
  readonly #onUncaughtError: (cause: Error) => void;
  #client: DictionaryWorkerClient | null = null;

  /** Starts nothing yet: `open` does, and tells when that fails. */
  constructor({
    poolName = "quinoa-dictionaries",
    directory = "/dictionaries",
    onUncaughtError,
  }: WorkerDictionaryStoreOptions) {
    this.#place = { poolName, directory };
    this.#onUncaughtError = onUncaughtError;
  }

  /** Starts the Worker and opens the pool, which nobody else may have open. */
  async open(): Promise<readonly StoredDictionary[]> {
    this.#client = new DictionaryWorkerClient(this.#onUncaughtError);
    return this.#client.call("open", this.#place);
  }

  /** Imports in the Worker. */
  async import(
    { id, format, files }: ImportJob,
    { signal, onProgress }: ImportOptions,
  ): Promise<StoredDictionary> {
    signal.throwIfAborted();
    const client = this.#started();
    const job = { id, format, files: files.map(sentFile) };
    /** Resolves once the Worker has nothing left of a cancelled import. */
    let cancelled: Promise<void> | null = null;
    /**
     * Cancels the import in the Worker. A failure of that is only reported: the
     * caller gets the reason of the signal in any case (ARCH-23).
     */
    const cancel = () => {
      cancelled = client
        .call("cancel", { id })
        .catch((cause) => this.#onUncaughtError(cause));
    };
    signal.addEventListener("abort", cancel, { once: true });
    try {
      return await client.call("import", job, onProgress);
    } finally {
      signal.removeEventListener("abort", cancel);
      if (cancelled) {
        await cancelled;
        signal.throwIfAborted();
      }
    }
  }

  /** Searches in the Worker. */
  async find(
    dictionary: string,
    by: "primary" | "secondary",
    key: string,
  ): Promise<readonly StoredArticle[]> {
    return this.#started().call("find", { dictionary, by, key });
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
