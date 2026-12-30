// The seam of STORE-1: where the app records are kept between visits.
import type {
  AppSettings,
  DictionaryListContent,
  LiveRecord,
  StoredRecord,
  VideoState,
} from "./records.ts";

/**
 * A write that failed because there is no room left, which the user is told in
 * other words than any other failure (STORE-15).
 */
export class StorageFullError extends Error {
  /** `options.cause` is what the platform reported; it only reaches the log. */
  constructor(options?: ErrorOptions) {
    super("The storage is full.", options);
    this.name = "StorageFullError";
  }
}

/**
 * An opening that failed because a newer version of the app has written the data,
 * which this one cannot read (BUILD-15).
 */
export class NewerDataError extends Error {
  /** `options.cause` is what the platform reported; it only reaches the log. */
  constructor(options?: ErrorOptions) {
    super("The data was written by a newer version of the app.", options);
    this.name = "NewerDataError";
  }
}

/**
 * How far a reader of changes has come. Opaque: only its repository knows what
 * it means. It is a local revision and no modification time, because clocks go
 * back and external changes are older than their arrival.
 */
export interface ChangeCursor {
  readonly revision: number;
}

/** What `changesAfter` gives. */
export interface RecordChanges<Content> {
  readonly records: readonly StoredRecord<Content>[];
  /** Where to go on from; null as long as there has never been a change. */
  readonly cursor: ChangeCursor | null;
}

/**
 * The records of one kind.
 *
 * Every write is whole or not at all, and writes take effect in the order of the
 * calls. A read sees every write called before it, awaited or not. What goes in
 * and what comes out are copies, taken at the call: changing such an object
 * later does not change what is stored.
 *
 * A write rejects with a StorageFullError when there is no room for it, and
 * otherwise with the reason of the platform.
 *
 * There is no `remove` on purpose: the MVP removes no Video state, and a later
 * removal writes a tombstone and never deletes a record (STORE-13, SEAM-10).
 */
export interface RecordRepository<Content> {
  /** The record with this key; null when there is none or only a tombstone. */
  find(key: string): Promise<LiveRecord<Content> | null>;
  /**
   * Writes the whole record in the place of the one with its key, also when that
   * was written elsewhere since: the last writer wins (STORE-12). Resolves once
   * the platform has committed it.
   */
  put(record: LiveRecord<Content>): Promise<void>;
  /**
   * Reads the record with this key, null when there is none or only a tombstone,
   * and writes what `change` makes of it in its place, as one transaction: no
   * other write comes between, also none of another connection (STORE-22).
   * `change` keeps the key and gives its record at once. When it throws, nothing
   * is written and this rejects with what it has thrown. Resolves with what was
   * stored, once the platform has committed it.
   */
  update(
    key: string,
    change: (current: LiveRecord<Content> | null) => LiveRecord<Content>,
  ): Promise<LiveRecord<Content>>;
  /**
   * Stores the record under its key and takes away the one at `from`, as one
   * write (OPEN-11). It is no deletion and leaves no tombstone: the record goes
   * on under its id.
   */
  rekey(from: string, record: LiveRecord<Content>): Promise<void>;
  /**
   * Every record changed since `cursor` was given, tombstones too, or every one
   * there is for null. The oldest change comes first; a record changed several
   * times is there once, as it is now.
   */
  changesAfter(cursor: ChangeCursor | null): Promise<RecordChanges<Content>>;
  /**
   * Takes over changes made elsewhere, all or none of them: each in the place of
   * the record with its key, unless that one was modified at the same time or
   * later. A tombstone takes the content of the record away.
   */
  applyExternal(records: readonly StoredRecord<Content>[]): Promise<void>;
}

/** One repository for each kind of record, over one open connection. */
export interface Repositories {
  /** One record, under APP_SETTINGS_KEY. */
  readonly appSettings: RecordRepository<AppSettings>;
  /** One record for each video, under its Video fingerprint (SEAM-8). */
  readonly videoStates: RecordRepository<VideoState>;
  /** One record, under DICTIONARY_LIST_KEY (STORE-21). */
  readonly dictionaryList: RecordRepository<DictionaryListContent>;
  /**
   * Gives the connection up, which lets go of the stored data for others, such
   * as a newer version of the app. What was called before still completes; what
   * is called after rejects.
   */
  close(): void;
}

/** What an opening tells of the other tabs of the app, whose version may differ. */
export interface StorageEvents {
  /**
   * The opening has to wait, because a connection of an older version of the app
   * stays open although it was told of this one (BUILD-16).
   */
  onBlocked?(): void;
  /**
   * A newer version of the app wants the records and waits until this connection
   * is closed (BUILD-14). It stays open and works until then.
   */
  onNewerVersion?(): void;
}

/** Where the app keeps its records. */
export interface AppStorage {
  /**
   * Opens a connection of its own to the records. Rejects when they cannot be
   * opened, for example because a migration failed; they then stay as they were
   * (STORE-16). It rejects with a NewerDataError when a newer version of the app
   * has opened them before.
   */
  open(events?: StorageEvents): Promise<Repositories>;
}
