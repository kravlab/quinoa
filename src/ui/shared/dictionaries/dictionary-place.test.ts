// The place of a dictionary among the imported ones (DICT-25).
import { describe, expect, it } from "vitest";

import {
  damagedReport,
  type DictionaryRow,
} from "../../../core/dictionaries/dictionary-list.ts";
import { IMPORTED } from "../../../core/testing/picked-dictionaries.ts";
import { placeAmongImported } from "./dictionary-place.ts";

/** The row of an import under way. */
const importing = (id: string): DictionaryRow => ({
  id,
  name: id,
  state: "importing",
  progress: 0,
});
/** The row of an imported dictionary. */
const imported = (id: string): DictionaryRow => ({ id, name: id, ...IMPORTED });
/** The row of a dictionary that could not be opened. */
const damaged = (id: string): DictionaryRow => ({
  id,
  name: null,
  state: "damaged",
  enabled: true,
  damaged: damagedReport(id, null),
});

describe("the place among the imported dictionaries", () => {
  it("counts the damaged ones, but no import that is under way", () => {
    const rows = [
      importing("a"),
      imported("one"),
      importing("b"),
      damaged("two"),
      imported("three"),
      importing("c"),
    ];

    const places = ["one", "two", "three"].map((id) =>
      placeAmongImported(rows, id),
    );

    expect(places).toEqual([
      { place: 0, isFirst: true, isLast: false },
      { place: 1, isFirst: false, isLast: false },
      { place: 2, isFirst: false, isLast: true },
    ]);
  });
});
