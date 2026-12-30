// The rows of the dictionary settings, one per dictionary (DICT-25).
import type { Report } from "../codes.ts";
import { createValue, type Value } from "../observable.ts";
import type { DictionaryListEntry } from "../records.ts";
import type { StoredDictionary } from "./dictionary-store.ts";

/** Why a dictionary was not imported. */
export type ImportFailedReport = Extract<
  Report,
  { code: "dict.import-failed" }
>;

/** That a dictionary is damaged. */
export type DamagedReport = Extract<Report, { code: "dict.damaged" }>;

/** That a dictionary has no word forms although it should (DICT-24, DICT-29). */
export type WithoutFormsReport = Extract<
  Report,
  { code: "dict.hunspell-unusable" }
>;

/** Says that the dictionary of this row is damaged. */
export const damagedReport = (
  dictionary: string,
  name: string | null,
): DamagedReport => ({ code: "dict.damaged", params: { dictionary, name } });

/** One dictionary as the dictionary settings list it (DICT-25). */
export type DictionaryRow = {
  /** The same from the pick on, in every state and at every later visit. */
  readonly id: string;
} & (NamedRow | DamagedRow);

/**
 * An imported dictionary whose file could not be opened at the start (DICT-20). It
 * has its place among the others, but no Tab.
 */
interface DamagedRow {
  readonly state: "damaged";
  /** The name the dictionary gives itself; null when it cannot be read. */
  readonly name: string | null;
  /** Whether what replaces it will be enabled (DICT-31). */
  readonly enabled: boolean;
  readonly damaged: DamagedReport;
}

/** The row of a dictionary that has told its name, or whose files have one. */
type NamedRow = {
  /**
   * The name the dictionary gives itself; the base name of its files while it is
   * imported, and after a failure that came before that name was read.
   */
  readonly name: string;
} & (
  | {
      readonly state: "imported";
      /** Whether it is searched, and so has a Tab (DICT-25). */
      readonly enabled: boolean;
      /** That a lookup found its file damaged; null while none has (DICT-20). */
      readonly damaged: DamagedReport | null;
      /**
       * That it was imported without word forms, until it is imported again; null
       * when nothing is wrong with them (ERR-20).
       */
      readonly withoutForms: WithoutFormsReport | null;
    }
  /** Waiting for its turn, or running; `progress` is from 0 to 1. */
  | { readonly state: "importing"; readonly progress: number }
  /** It stays until the user dismisses it or picks its files again (DICT-8). */
  | { readonly state: "failed"; readonly failure: ImportFailedReport }
);

/** The row of a dictionary that could be opened, or was just imported. */
export type ImportedRow = Extract<DictionaryRow, { state: "imported" }>;

/**
 * The row of a dictionary that the store has, as its entry has it: `damaged` is
 * whether a lookup has found it so.
 */
export const importedRow = (
  { id, name, withoutForms: reason }: StoredDictionary,
  { enabled, damaged }: Omit<DictionaryListEntry, "id">,
): ImportedRow => ({
  id,
  name,
  state: "imported",
  enabled,
  damaged: damaged ? damagedReport(id, name) : null,
  withoutForms: reason
    ? {
        code: "dict.hunspell-unusable",
        params: { dictionary: id, name, reason },
      }
    : null,
});

/** The row of a dictionary that the store has, but could not open. */
export const damagedRow = (id: string, enabled: boolean): StoredRow => ({
  id,
  name: null,
  state: "damaged",
  enabled,
  damaged: damagedReport(id, null),
});

/** The row of a dictionary that the store has, damaged or not. */
export type StoredRow = Extract<
  DictionaryRow,
  { state: "imported" | "damaged" }
>;

/**
 * Whether the store has the dictionary of this row, damaged or not. Such a one has
 * an entry in the Dictionary list, and so a place among the others (DICT-25).
 */
export const isStored = (row: DictionaryRow): row is StoredRow =>
  row.state === "imported" || row.state === "damaged";

/** The row of an import that waits, runs or has failed. */
export type ImportRow = Exclude<DictionaryRow, StoredRow>;

/** The row of an import that waits or runs, in this tab or another one (DICT-33). */
export type RunningImportRow = Extract<DictionaryRow, { state: "importing" }>;

/** The rows with a way to find a single one. */
export interface DictionaryList extends Value<readonly DictionaryRow[]> {
  /** The row with this id; undefined without one. */
  find(id: string): DictionaryRow | undefined;
}

/** A list without rows. */
export function createDictionaryList(): DictionaryList {
  const rows = createValue<readonly DictionaryRow[]>([]);
  return {
    ...rows,
    find: (id) => rows.get().find((row) => row.id === id),
  };
}
