// The app records and what each of them holds (STORE-2, STORE-3, STORE-5,
// STORE-21).
import type { AudioPreference } from "./audio/audio-preference.ts";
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
  /**
   * The `number` of the Audio track that the user chose for this video, which may
   * not be there or playable now; absent as long as none was chosen.
   */
  readonly audioTrack?: number;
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
  /** Absent as long as the user has chosen no Audio track. */
  readonly audioPreference?: AudioPreference;
  /**
   * The user has said whether to download the decoder of old video formats, so the
   * app does not ask again; absent until then.
   */
  readonly decoderOfferAnswered?: true;
}

/** The key of the one App settings record there is. */
export const APP_SETTINGS_KEY = "app";

/** The imported dictionaries and what is known of each (STORE-21). */
export interface DictionaryListContent {
  /**
   * In the order of their Tabs. One whose dictionary is not available stays, as
   * that dictionary may be there again at a later visit (STORE-19).
   */
  readonly dictionaries: readonly DictionaryListEntry[];
}

/** What the Dictionary list holds for one imported dictionary (STORE-21). */
export interface DictionaryListEntry {
  /** The id the DictionaryStore keeps the dictionary under. */
  readonly id: string;
  readonly enabled: boolean;
  /** Whether a lookup has found it damaged (DICT-20). */
  readonly damaged: boolean;
}

/** The key of the one Dictionary list record there is. */
export const DICTIONARY_LIST_KEY = "dictionaries";
