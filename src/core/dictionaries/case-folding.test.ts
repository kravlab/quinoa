// Full Unicode case folding, which the keys of dictionaries need (DICT-10).
import commonFolding from "@unicode/unicode-17.0.0/Case_Folding/C/code-points.mjs";
import fullFolding from "@unicode/unicode-17.0.0/Case_Folding/F/code-points.mjs";
import { describe, expect, it } from "vitest";
import { foldCase } from "./case-folding.ts";

describe("foldCase()", () => {
  it("folds both cases of a letter to one", () => {
    expect(foldCase("Run RUN")).toBe("run run");
  });

  it("gives several code points where full folding does", () => {
    // "Stra\u00dfe" and the ligature U+FB01.
    expect(foldCase("Stra\u00dfe \ufb01")).toBe("strasse fi");
  });

  it("folds a sigma the same at the end of a word as inside it", () => {
    // Capital, final and small sigma, each at the end.
    expect(foldCase("\u039f\u03a3 \u03bf\u03c2 \u03bf\u03c3")).toBe(
      "\u03bf\u03c3 \u03bf\u03c3 \u03bf\u03c3",
    );
  });

  // Without the Turkish mappings (status T), which neither C nor F holds.
  // It goes over 1.1 million code points, which a busy CI runner may need more than the default 5 s for.
  it("agrees with CaseFolding.txt, statuses C and F, on every code point", () => {
    const mismatches: string[] = [];
    for (let point = 0; point <= 0x10ffff; point += 1) {
      const expected = String.fromCodePoint(
        ...(fullFolding.get(point) ?? [commonFolding.get(point) ?? point]),
      );
      if (foldCase(String.fromCodePoint(point)) !== expected) {
        mismatches.push(point.toString(16));
      }
    }
    expect(mismatches).toEqual([]);
  }, 30_000);
});
