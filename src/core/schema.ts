// The schema of the app records and how stored records follow it (STORE-1).
//
// It is about content only: which stores a platform keeps, and when it runs the
// migrations, is its own matter.
import type { StoredRecord } from "./records.ts";

/** The kinds of app records, each of which has a store of its own. */
export type RecordKind = "appSettings" | "videoStates" | "dictionaryList";

/**
 * Brings the content of a record from one schema version to the next: a pure
 * function for each kind, which gets what the version before has stored.
 */
export type Migration = Readonly<
  Record<RecordKind, (content: unknown) => unknown>
>;

/** The first one leads from version 1 to 2, the next from 2 to 3, and so on. */
export const MIGRATIONS: readonly Migration[] = [];

/** The version that `migrations` lead to, so that the two cannot disagree. */
export function schemaVersionOf(migrations: readonly Migration[]): number {
  return migrations.length + 1;
}

/** The version of the content that this code reads and writes. */
export const SCHEMA_VERSION = schemaVersionOf(MIGRATIONS);

/**
 * `record` as the current version has it. A migration is no change by the user,
 * so the modification time stays. No record may be newer than the current
 * version: a platform refuses to open such data.
 */
export function toCurrentSchema(
  kind: RecordKind,
  record: StoredRecord<unknown>,
  migrations: readonly Migration[] = MIGRATIONS,
): StoredRecord<unknown> {
  const schemaVersion = schemaVersionOf(migrations);
  if (record.deleted) return { ...record, schemaVersion };
  let { content } = record;
  for (const migration of migrations.slice(record.schemaVersion - 1)) {
    content = migration[kind](content);
  }
  return { ...record, schemaVersion, content };
}
