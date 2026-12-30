// Where a dictionary stands among the imported ones (DICT-25).
import {
  isStored,
  type DictionaryRow,
} from "../../../core/dictionaries/dictionary-list.ts";

/** The place of an imported dictionary, as `dict.move` counts it. */
export interface DictionaryPlace {
  /** From 0 on. */
  readonly place: number;
  /** Whether it cannot move further up. */
  readonly isFirst: boolean;
  /** Whether it cannot move further down. */
  readonly isLast: boolean;
}

/**
 * The place of the imported dictionary `id`, damaged or not, in the list `rows`.
 * The rows of imports that run or have failed have no place, so they do not count.
 */
export function placeAmongImported(
  rows: readonly DictionaryRow[],
  id: string,
): DictionaryPlace {
  const imported = rows.filter(isStored);
  const place = imported.findIndex((row) => row.id === id);
  return { place, isFirst: place === 0, isLast: place === imported.length - 1 };
}
