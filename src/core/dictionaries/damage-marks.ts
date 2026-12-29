// What happens when an imported dictionary turns out to be damaged (DICT-20).
import type { Reporter } from "../reporter.ts";
import { damagedReport, type DictionaryList } from "./dictionary-list.ts";
import type { DamagedDictionary, LookupFailure } from "./dictionary-store.ts";

/** The dictionaries that this visit has found damaged. */
export interface DamageMarks {
  /** Whether a lookup of this tab has found this dictionary damaged. */
  isFound(id: string): boolean;
  /**
   * Marks an imported dictionary that a lookup has found damaged and reports the
   * `cause`; does nothing for any other id.
   */
  found(id: string, cause: LookupFailure): void;
  /** Reports the dictionaries that the store could not open. */
  unopened(damaged: readonly DamagedDictionary[]): void;
}

/** The marks of the dictionaries in `list`, each reported once in a visit. */
export function createDamageMarks({
  list,
  reporter,
  mark,
}: {
  list: Pick<DictionaryList, "find">;
  reporter: Reporter;
  /** Keeps in the Dictionary list that this dictionary is damaged. */
  mark: (id: string) => void;
}): DamageMarks {
  const found = new Set<string>();
  /**
   * The dictionaries reported in this visit. Their rows cannot tell, as the mark may
   * be of another tab or an earlier visit.
   */
  const reported = new Set<string>();
  /** Reports the damage of a dictionary, unless that was done. */
  const report = (id: string, name: string | null, cause: Error) => {
    if (reported.has(id)) return;
    reported.add(id);
    reporter.report(damagedReport(id, name), cause);
  };
  return {
    isFound: (id) => found.has(id),
    found(id, cause) {
      const row = list.find(id);
      if (row?.state !== "imported") return;
      found.add(id);
      if (!row.damaged) mark(id);
      report(id, row.name, cause);
    },
    unopened(damaged) {
      for (const { id, cause } of damaged) report(id, null, cause);
    },
  };
}
