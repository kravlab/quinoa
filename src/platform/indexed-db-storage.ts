// AppStorage of core on IndexedDB (STORE-1).
import {
  NewerDataError,
  type AppStorage,
  type RecordRepository,
  type Repositories,
  type StorageEvents,
} from "../core/app-storage.ts";
import type { LiveRecord, StoredRecord } from "../core/records.ts";
import {
  MIGRATIONS,
  schemaVersionOf,
  toCurrentSchema,
  type Migration,
  type RecordKind,
} from "../core/schema.ts";
import { abort, ignorePlatformFailure, resultOf, write } from "./indexed-db.ts";

/** The names of the two object stores that a kind of record has. */
interface StoreNames {
  readonly records: string;
  /**
   * The change log: a line for every write, under a revision that the browser
   * counts up. A write that had to read the highest revision first would be
   * lost with a page that is left before the answer (STORE-11).
   */
  readonly log: string;
}

/** The object stores of each kind, apart so that no kind waits for another. */
const STORES: Readonly<Record<RecordKind, StoreNames>> = {
  appSettings: { records: "app-settings", log: "app-settings-log" },
  videoStates: { records: "video-states", log: "video-states-log" },
  dictionaryList: { records: "dictionary-list", log: "dictionary-list-log" },
};

/**
 * Every kind of record, taken from the stores, so that a migration leaves none
 * out. The type of `STORES` allows no other keys.
 */
const KINDS = Object.keys(STORES) as readonly RecordKind[];

/** What an object store of records holds. */
interface Row<Content> {
  readonly record: StoredRecord<Content>;
}

/** A line of a change log: the record with this key was written. */
interface LogLine {
  readonly key: string;
  /** Its place in the order of all writes to the records of its kind. */
  readonly revision: number;
}

/** The index of every change log over the keys of the records. */
const LOG_KEYS = "key";

/** Creates the object stores in a database that is new. */
function createStores(db: IDBDatabase): void {
  for (const { records, log } of Object.values(STORES)) {
    db.createObjectStore(records, { keyPath: "record.key" });
    db.createObjectStore(log, {
      keyPath: "revision",
      autoIncrement: true,
    }).createIndex(LOG_KEYS, "key");
  }
}

/**
 * Migrates every record, one after another, so that the bytes of all videos are
 * never in memory at once. The change logs stay as they are: a migration is no
 * change that a reader of changes has to hear of.
 */
async function migrate(
  transaction: IDBTransaction,
  migrations: readonly Migration[],
): Promise<void> {
  for (const kind of KINDS) {
    const records = transaction.objectStore(STORES[kind].records);
    for (const key of await resultOf(records.getAllKeys())) {
      const row: Row<unknown> = await resultOf(records.get(key));
      const record = toCurrentSchema(kind, row.record, migrations);
      await resultOf(records.put({ ...row, record }));
    }
  }
}

/** The records of one kind, over an open connection. */
function createRepository<Content>(
  db: IDBDatabase,
  names: StoreNames,
): RecordRepository<Content> {
  const both = [names.records, names.log];
  /** The record with this key; null when there is none or only a tombstone. */
  const liveIn = async (
    records: IDBObjectStore,
    key: string,
  ): Promise<LiveRecord<Content> | null> => {
    const row: Row<Content> | undefined = await resultOf(records.get(key));
    return row && !row.record.deleted ? row.record : null;
  };
  /**
   * Puts a record in the place of the one with its key and adds its line to the
   * log; resolves with the line. It is not async, so that a request the browser
   * refuses to take throws before the caller can commit the others.
   */
  const store = (
    transaction: IDBTransaction,
    record: StoredRecord<Content>,
  ): Promise<LogLine> => {
    const { key } = record;
    const row: Row<Content> = { record };
    transaction.objectStore(names.records).put(row);
    const added = transaction.objectStore(names.log).add({ key });
    return resultOf(added).then((revision) => ({
      key,
      revision: Number(revision),
    }));
  };
  /**
   * Deletes the lines of the same keys that are older than these. It has to read,
   * so it is no part of the write before it, which a page that is left would
   * lose with it. Nobody waits for it either: lines that stay change no answer,
   * and the next write of their key has them deleted.
   */
  const deleteOlder = (lines: readonly LogLine[]): void => {
    write(db, [names.log], async (transaction) => {
      const log = transaction.objectStore(names.log);
      for (const { key, revision } of lines) {
        const revisions = await resultOf(log.index(LOG_KEYS).getAllKeys(key));
        for (const older of revisions) {
          if (Number(older) < revision) await resultOf(log.delete(older));
        }
      }
    }).catch(ignorePlatformFailure);
  };
  /**
   * Stores a record and takes away the one at `from`, if that is another key.
   * The page may be left right after the call (STORE-11): so all is requested
   * and committed at once, and nothing waits for an answer to the page.
   */
  const replace = async (from: string, record: StoredRecord<Content>) => {
    const line = await write(db, both, async (transaction) => {
      if (from !== record.key) {
        transaction.objectStore(names.records).delete(from);
      }
      const stored = store(transaction, record);
      // The browser would otherwise first wait for what the page still wants.
      transaction.commit();
      return stored;
    });
    // Every line of a key that was moved away is older than the move.
    const moved = { ...line, key: from };
    deleteOlder([line, moved]);
  };
  return {
    async find(key) {
      const records = db.transaction(names.records).objectStore(names.records);
      return liveIn(records, key);
    },
    put: (record) => replace(record.key, record),
    async update(key, change) {
      const { line, next } = await write(db, both, async (transaction) => {
        const records = transaction.objectStore(names.records);
        // A copy already here, as the change may keep what it gives.
        const next = structuredClone(change(await liveIn(records, key)));
        const stored = store(transaction, next);
        // As in `replace`; only the answer to the read has to be waited for.
        transaction.commit();
        return { line: await stored, next };
      });
      deleteOlder([line]);
      return next;
    },
    rekey: replace,
    async changesAfter(cursor) {
      const transaction = db.transaction(both);
      const lines: LogLine[] = await resultOf(
        transaction
          .objectStore(names.log)
          .getAll(cursor && IDBKeyRange.lowerBound(cursor.revision, true)),
      );
      // Only the last line of a key counts, and it gives the place of the key.
      const latest = new Map(lines.map(({ key, revision }) => [key, revision]));
      const keys = lines
        .filter(({ key, revision }) => latest.get(key) === revision)
        .map(({ key }) => key);
      const records = transaction.objectStore(names.records);
      const rows: (Row<Content> | undefined)[] = await Promise.all(
        keys.map((key) => resultOf(records.get(key))),
      );
      const last = lines.at(-1);
      return {
        records: rows.flatMap((row) => (row ? [row.record] : [])),
        cursor: last ? { revision: last.revision } : cursor,
      };
    },
    async applyExternal(external) {
      const copies = structuredClone(external);
      const written = await write(db, both, async (transaction) => {
        const records = transaction.objectStore(names.records);
        const lines: LogLine[] = [];
        for (const record of copies) {
          const local: Row<Content> | undefined = await resultOf(
            records.get(record.key),
          );
          if (!local || record.modifiedAt > local.record.modifiedAt) {
            lines.push(await store(transaction, record));
          }
        }
        return lines;
      });
      deleteOlder(written);
    },
  };
}

/**
 * What core is told about a failed opening. The browser gives a VersionError when
 * the database has a higher version than the one asked for (BUILD-15).
 */
function toOpenError(cause: DOMException | null): unknown {
  return cause?.name === "VersionError" ? new NewerDataError({ cause }) : cause;
}

/**
 * Opens the database, whose version is that of the schema. A new one gets its
 * stores and an older one is migrated, in the transaction that raises its
 * version: when that fails, it rejects with the reason and the database stays at
 * its old version with its old data.
 */
function openDatabase(
  name: string,
  migrations: readonly Migration[],
  { onBlocked, onNewerVersion }: StorageEvents,
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, schemaVersionOf(migrations));
    request.onupgradeneeded = ({ oldVersion }) => {
      if (oldVersion === 0) return createStores(request.result);
      // There always is one during this event.
      const transaction = request.transaction!;
      migrate(transaction, migrations).catch((cause) => {
        // First, because the request would only tell that it was aborted.
        reject(transaction.error ?? cause);
        abort(transaction);
      });
    };
    request.onblocked = () => onBlocked?.();
    request.onsuccess = () => {
      const db = request.result;
      // Set here, as the event may come before what awaits the opening goes on.
      db.onversionchange = () => onNewerVersion?.();
      resolve(db);
    };
    request.onerror = () => reject(toOpenError(request.error));
  });
}

/**
 * The records in the IndexedDB database `name` of this origin, in the schema that
 * `migrations` lead to. Both are the app's own unless a test gives others.
 */
export function createIndexedDbStorage({
  name = "quinoa",
  migrations = MIGRATIONS,
}: {
  name?: string;
  migrations?: readonly Migration[];
} = {}): AppStorage {
  return {
    async open(events = {}): Promise<Repositories> {
      const db = await openDatabase(name, migrations, events);
      return {
        appSettings: createRepository(db, STORES.appSettings),
        videoStates: createRepository(db, STORES.videoStates),
        dictionaryList: createRepository(db, STORES.dictionaryList),
        close: () => db.close(),
      };
    },
  };
}
