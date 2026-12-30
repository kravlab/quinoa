import type {
  AppStorage,
  RecordRepository,
  Repositories,
  StorageEvents,
} from "../app-storage.ts";
import type {
  AppSettings,
  DictionaryListContent,
  StoredRecord,
  VideoState,
} from "../records.ts";
import type { RecordKind } from "../schema.ts";
import { FakeConnections } from "./fake-connections.ts";

/**
 * A deep copy of a value made of plain objects, arrays and bytes, which is what
 * records are; core has no structuredClone.
 */
function copyOf(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return value;
  if (value instanceof Uint8Array) return value.slice();
  if (Array.isArray(value)) return value.map(copyOf);
  return Object.fromEntries(
    Object.entries(value).map(([name, part]) => [name, copyOf(part)]),
  );
}

/** The same for a record: a copy has the type of what it was made of. */
const copyRecord = <Stored extends StoredRecord<unknown>>(record: Stored) =>
  copyOf(record) as Stored;

/** The records of one kind, which every connection shares. */
class RecordTable<Content> {
  /** By key, with the place of each in the order of all writes. */
  readonly rows = new Map<
    string,
    { readonly record: StoredRecord<Content>; readonly revision: number }
  >();

  /** How many writes were called, also those that failed. */
  writes = 0;
  #revision = 0;

  /** Puts a copy of `record` in the place of the one with its key. */
  store(record: StoredRecord<Content>): void {
    this.#revision += 1;
    this.rows.set(record.key, {
      record: copyRecord(record),
      revision: this.#revision,
    });
  }
}

/**
 * A promise that waits, and the function that ends the wait; the fakes hold back
 * with it what a test wants to be slow.
 */
export function hold(): { held: Promise<void>; letGo: () => void } {
  let letGo!: () => void;
  const held = new Promise<void>((resolve) => {
    letGo = resolve;
  });
  return { held, letGo };
}

/** What can be made to fail. */
type Operation = "open" | "read" | "write";

/**
 * Stands in for the storage of the browser in unit tests, in memory. It keeps
 * its records for as long as it lives, so that apps started one after another on
 * the same one are like visits of the same user.
 */
export class FakeAppStorage implements AppStorage {
  readonly #appSettings: RecordTable<AppSettings>;
  readonly #videoStates: RecordTable<VideoState>;
  readonly #dictionaryList: RecordTable<DictionaryListContent>;
  /** The connections of every version of the app to these records. */
  readonly #shared: FakeConnections;
  /** The version of the app that this storage is of. */
  readonly #version: number;
  readonly #failures = new Map<Operation, unknown>();

  /** What an opening waits for; settled as long as none is held back. */
  #gate: Promise<void> = Promise.resolve();
  /** The same for the end of a write. */
  #writeGate: Promise<void> = Promise.resolve();
  /** The same for the end of a `find`. */
  #readGate: Promise<void> = Promise.resolve();

  /**
   * Without records; or with those of `newerThan`, which both then share, as the
   * next version of the app has them.
   */
  constructor({ newerThan }: { newerThan?: FakeAppStorage } = {}) {
    this.#appSettings = newerThan ? newerThan.#appSettings : new RecordTable();
    this.#videoStates = newerThan ? newerThan.#videoStates : new RecordTable();
    this.#dictionaryList = newerThan
      ? newerThan.#dictionaryList
      : new RecordTable();
    this.#shared = newerThan ? newerThan.#shared : new FakeConnections();
    this.#version = newerThan ? newerThan.#version + 1 : 1;
  }

  /** How many connections are open now. */
  get connections(): number {
    return this.#shared.count;
  }

  /** How many writes were called for each kind, also those that failed. */
  get writes(): Readonly<Record<RecordKind, number>> {
    return {
      appSettings: this.#appSettings.writes,
      videoStates: this.#videoStates.writes,
      dictionaryList: this.#dictionaryList.writes,
    };
  }

  /** Makes every later `open` reject with `cause`. */
  failOpen(cause: unknown): void {
    this.#failures.set("open", cause);
  }

  /** Makes every later read of every kind, and every `update`, reject with `cause`. */
  failReads(cause: unknown): void {
    this.#failures.set("read", cause);
  }

  /** Makes every later write of every kind reject with `cause`. */
  failWrites(cause: unknown): void {
    this.#failures.set("write", cause);
  }

  /** Ends every failure. */
  restore(): void {
    this.#failures.clear();
  }

  /** Holds every later `open` back until the returned function is called. */
  holdOpen(): () => void {
    const { held, letGo } = hold();
    this.#gate = held;
    return letGo;
  }

  /**
   * Holds the end of every later write back until the returned function is
   * called, as a browser that is slow to commit does. A write told to fail still
   * rejects at once, so that it can end before an older one.
   */
  holdWrites(): () => void {
    const { held, letGo } = hold();
    this.#writeGate = held;
    return letGo;
  }

  /** Holds the end of every later `find` back until the function is called. */
  holdReads(): () => void {
    const { held, letGo } = hold();
    this.#readGate = held;
    return letGo;
  }

  /** Opens one more connection to the same records. */
  async open(events: StorageEvents = {}): Promise<Repositories> {
    await this.#gate;
    await this.#shared.admit(this.#version, events);
    this.#failIfTold("open");
    const disconnect = this.#shared.connect(this.#version, events);
    let closed = false;
    /** Throws when an operation called now is to reject. */
    const check = (operation: Operation) => {
      if (closed) throw new Error("The connection is closed.");
      this.#failIfTold(operation);
    };
    return {
      appSettings: this.#connect(this.#appSettings, check),
      videoStates: this.#connect(this.#videoStates, check),
      dictionaryList: this.#connect(this.#dictionaryList, check),
      close: () => {
        disconnect();
        closed = true;
      },
    };
  }

  /** Throws the cause when the test told this operation to fail. */
  #failIfTold(operation: Operation): void {
    if (this.#failures.has(operation)) throw this.#failures.get(operation);
  }

  /**
   * The repository of one connection over `table`. Its functions are async so
   * that what `check` throws rejects, and do all of their work at the call.
   */
  #connect<Content>(
    table: RecordTable<Content>,
    check: (operation: Operation) => void,
  ): RecordRepository<Content> {
    /** Counts a write, and does it unless it is to fail; gives what `work` does. */
    const write = async <Result>(work: () => Result): Promise<Result> => {
      table.writes += 1;
      check("write");
      const result = work();
      await this.#writeGate;
      return result;
    };
    /** A copy of the record with this key; null for none or a tombstone. */
    const live = (key: string) => {
      const record = table.rows.get(key)?.record;
      return record && !record.deleted ? copyRecord(record) : null;
    };
    return {
      find: async (key) => {
        check("read");
        const found = live(key);
        await this.#readGate;
        return found;
      },
      async put(record) {
        await write(() => table.store(record));
      },
      async update(key, change) {
        return write(() => {
          // It reads too, so it fails with the reads as well.
          check("read");
          const next = change(live(key));
          table.store(next);
          return copyRecord(next);
        });
      },
      async rekey(from, record) {
        await write(() => {
          table.rows.delete(from);
          table.store(record);
        });
      },
      async changesAfter(cursor) {
        check("read");
        const rows = [...table.rows.values()]
          .filter(({ revision }) => revision > (cursor?.revision ?? 0))
          .toSorted((a, b) => a.revision - b.revision);
        const last = rows.at(-1);
        return {
          records: rows.map(({ record }) => copyRecord(record)),
          cursor: last ? { revision: last.revision } : cursor,
        };
      },
      async applyExternal(records) {
        await write(() => {
          for (const record of records) {
            const local = table.rows.get(record.key)?.record;
            if (!local || record.modifiedAt > local.modifiedAt) {
              table.store(record);
            }
          }
        });
      },
    };
  }
}
