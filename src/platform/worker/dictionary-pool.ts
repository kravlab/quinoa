// The one pool of files that holds every dictionary (DICT-1, DICT-3): SQLite with
// its opfs-sahpool VFS, used directly as a library.
import initSqlite, {
  type Database,
  type SAHPoolUtil,
} from "@sqlite.org/sqlite-wasm";
import type { PoolPlace } from "./dictionary-protocol.ts";
import type { SqliteLog } from "./sqlite-log.ts";

/** What the file of a dictionary is called after its id. */
const EXTENSION = ".sqlite3";

/**
 * How long the owner of the pool waits for its files, in milliseconds. Its Worker
 * opens them only once it holds the owner lock, so whoever still has them is on
 * the way out: the browser may free the files of a Worker later than its locks.
 * That is so at a first opening too, for example after several tabs have reloaded
 * together (BUILD-13).
 */
const HANDOVER_MS = 5000;

/** The pause between two tries to open a pool that somebody else has open. */
const RETRY_MS = 50;

/** The file of a dictionary in the pool, whose names are absolute URL paths. */
const pathOf = (id: string) => `/${encodeURIComponent(id)}${EXTENSION}`;

/** Every dictionary file of the pool by the id of its dictionary. */
export class DictionaryPool {
  readonly #files: SAHPoolUtil;
  /** The slots that the pool counts in its capacity but can never use. */
  #deadSlots = 0;

  /** Made only by `open`, as installing the pool is asynchronous. */
  private constructor(files: SAHPoolUtil) {
    this.#files = files;
  }

  /**
   * Opens the pool, or makes it when there is none. Rejects when somebody else
   * has it open for longer than HANDOVER_MS, and never takes a file away then
   * (STORE-19).
   */
  static async open(
    { poolName, directory }: PoolPlace,
    log: SqliteLog,
  ): Promise<DictionaryPool> {
    // SQLite takes its loggers from here once, while it starts.
    Object.assign(globalThis, {
      sqlite3ApiConfig: { error: log.add, warn: log.add },
    });
    const sqlite = await initSqlite();
    const options = {
      name: poolName,
      directory,
      preserveOnInitFailure: true,
      // Without it every later try would give the failure of the first one. The
      // types of the library do not have it.
      forceReinitIfPreviouslyFailed: true,
    };
    const until = performance.now() + HANDOVER_MS;
    for (;;) {
      try {
        return new DictionaryPool(await sqlite.installOpfsSAHPoolVfs(options));
      } catch (cause) {
        const { name } = cause as DOMException;
        const isHeld = name === "NoModificationAllowedError";
        if (!isHeld || performance.now() >= until) throw cause;
        // Takes from the log what belongs to this try, as nobody reports it.
        log.explain(cause);
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }
    }
  }

  /** The ids of all files, also of those whose import was never finished. */
  ids(): string[] {
    return this.#files
      .getFileNames()
      .map((path) => decodeURIComponent(path.slice(1, -EXTENSION.length)));
  }

  /**
   * Makes room for one more file, which `connect` cannot do as it is synchronous,
   * and for a spare one (DICT-3). The pool counts a new slot before it writes
   * its header, so a slot whose write fails, as in a full storage, stays counted
   * and is never free.
   */
  async reserve(): Promise<void> {
    const wanted = this.ids().length + 2;
    while (this.#files.getCapacity() - this.#deadSlots < wanted) {
      const capacity = this.#files.getCapacity();
      try {
        // One at a time, so that a failure leaves one dead slot at most.
        await this.#files.reserveMinimumCapacity(capacity + 1);
      } catch (cause) {
        if (this.#files.getCapacity() > capacity) this.#deadSlots += 1;
        throw cause;
      }
    }
  }

  /** Opens the file of a dictionary, which is made when there is none. */
  connect(id: string): Database {
    return new this.#files.OpfsSAHPoolDb(pathOf(id));
  }

  /**
   * Whether the header that every SQLite file starts with is all zeros. Holds the
   * whole file in memory for a moment, as the pool gives no part of one: to be
   * asked only of a file that SQLite does not know as its own.
   */
  startsBlank(id: string): boolean {
    const header = this.#files.exportFile(pathOf(id)).subarray(0, 100);
    return header.every((byte) => byte === 0);
  }

  /** Removes the file of a dictionary, which must be closed; no file is fine. */
  remove(id: string): void {
    this.#files.unlink(pathOf(id));
  }
}
