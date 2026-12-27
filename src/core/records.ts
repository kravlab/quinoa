// The app records and what each of them holds (STORE-2, STORE-3, STORE-5).
import type { Speed } from "./speed.ts";
import type { TrackNumber } from "./subtitles/track-number.ts";
import type { TrackState } from "./subtitles/track-state.ts";
import type { UiChoice } from "./ui-choice.ts";

/** What every record carries, so that a sync can be added later (SEAM-10). */
export interface RecordMeta {
  /** A stable UUID from IdGenerator: it stays when the key changes (OPEN-11). */
  readonly id: string;
  /** What the record is found by; no two records of a kind share it. */
  readonly key: string;
  /** The version of the schema that `content` follows (STORE-1). */
  readonly schemaVersion: number;
  /** The time of the last change by Clock, in ms since the epoch. */
  readonly modifiedAt: number;
}

/** A record that is in use. */
export interface LiveRecord<Content> extends RecordMeta {
  readonly deleted: false;
  readonly content: Content;
}

/** What stays of a deleted record: that it is deleted, without its content. */
export interface Tombstone extends RecordMeta {
  readonly deleted: true;
}

/** A record as the storage holds it. */
export type StoredRecord<Content> = LiveRecord<Content> | Tombstone;

/**
 * What Quinoa remembers about one video (STORE-3). The key of its record is the
 * Video fingerprint and nothing else, never a path or a handle (SEAM-8).
 */
export interface VideoState {
  readonly speed: Speed;
  readonly positionMs: number;
  /** null for a place without a track. */
  readonly tracks: Readonly<Record<TrackNumber, TrackState | null>>;
}

/** What Quinoa remembers for all videos at once (STORE-2). */
export interface AppSettings {
  /** From 0 to 1; null as long as the user has not chosen one. */
  readonly volume: number | null;
  readonly muted: boolean;
  /** Which UI to load at a start (UI-2). */
  readonly ui: UiChoice;
  /** The size last chosen for each track; null when none was. */
  readonly fontSizePercent: Readonly<Record<TrackNumber, number | null>>;
  /**
   * In the order of their Tabs. One whose dictionary is not available stays, as
   * that dictionary may be there again at a later visit (STORE-19).
   */
  readonly dictionaries: readonly DictionaryEntry[];
}

/** What the user has chosen for one imported dictionary (STORE-2). */
export interface DictionaryEntry {
  /** The id the DictionaryStore keeps the dictionary under. */
  readonly id: string;
  readonly enabled: boolean;
}

/** The key of the one App settings record there is. */
export const APP_SETTINGS_KEY = "app";
