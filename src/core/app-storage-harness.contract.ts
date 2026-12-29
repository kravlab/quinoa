// What a test of the AppStorage contract is given: connections and records. In a
// file of its own, so that no part of the contract imports the file that puts
// the parts together.
import type { AppStorage, Repositories, StorageEvents } from "./app-storage.ts";
import {
  APP_SETTINGS_KEY,
  DICTIONARY_LIST_KEY,
  type AppSettings,
  type DictionaryListContent,
  type LiveRecord,
  type Tombstone,
  type VideoState,
} from "./records.ts";

/** A storage without records, with what the contract needs. */
export interface AppStorageHarness {
  /** Each `open` is one more connection to the same data, as another tab has. */
  readonly storage: AppStorage;
  /**
   * The same data as a newer version of the app has them, which makes them its own
   * when it opens them.
   */
  readonly newer: AppStorage;
  /**
   * Removes the data; runs after every test, when the contract has closed every
   * connection it opened.
   */
  dispose(): void | Promise<void>;
}

/** Opens a connection that is closed when the test ends. */
export type Connect = (events?: StorageEvents) => Promise<Repositories>;

/**
 * Gives a function that opens connections to one new storage, which is disposed
 * of when the test ends.
 */
export type StartStorage = () => Promise<Connect>;

/** The same for a storage that two versions of the app open. */
export type StartVersions = () => Promise<{
  readonly connect: Connect;
  /** Opens a connection as the newer version. */
  readonly connectNewer: Connect;
}>;

/** A Video state with a track, whose bytes are no valid text. */
export const VIDEO_STATE: VideoState = {
  speed: 1.25,
  positionMs: 61_500,
  tracks: {
    1: {
      fileName: "Episode 1.srt",
      bytes: new Uint8Array([0, 255, 128, 10, 13]),
      format: "srt",
      frameRates: { source: "23.976", target: "25" },
      offsetMs: -250,
      fontSizePercent: 5.5,
      encoding: "windows-1251",
      visible: false,
    },
    2: null,
  },
};

/** The record of a video; `change` says what is special about it. */
export function videoRecord(
  key: string,
  change: Partial<LiveRecord<VideoState>> = {},
): LiveRecord<VideoState> {
  return {
    id: `id of ${key}`,
    key,
    schemaVersion: 1,
    modifiedAt: 1000,
    deleted: false,
    content: VIDEO_STATE,
    ...change,
  };
}

/** What stays of the record of a video that was deleted at `modifiedAt`. */
export function videoTombstone(key: string, modifiedAt: number): Tombstone {
  return {
    id: `id of ${key}`,
    key,
    schemaVersion: 1,
    modifiedAt,
    deleted: true,
  };
}

/** The App settings record. */
export const SETTINGS_RECORD: LiveRecord<AppSettings> = {
  id: "id of the settings",
  key: APP_SETTINGS_KEY,
  schemaVersion: 1,
  modifiedAt: 2000,
  deleted: false,
  content: {
    volume: 0.35,
    muted: true,
    ui: "mobile",
    fontSizePercent: { 1: 6, 2: null },
  },
};

/** The Dictionary list record; `change` says what is special about it. */
export function dictionaryListRecord(
  change: Partial<LiveRecord<DictionaryListContent>> = {},
): LiveRecord<DictionaryListContent> {
  return {
    id: "id of the list",
    key: DICTIONARY_LIST_KEY,
    schemaVersion: 1,
    modifiedAt: 3000,
    deleted: false,
    content: {
      dictionaries: [
        { id: "id of a dictionary", enabled: false, damaged: false },
        { id: "id of another", enabled: true, damaged: true },
      ],
    },
    ...change,
  };
}
