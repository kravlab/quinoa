// Which of several files has a wanted base name, and the order of names (OPEN-15).
import { describe, expect, it } from "vitest";
import { byCodePoints, findByBaseName } from "./file-names.ts";

/** A base name as a caller with a longer extension takes it, unlike "up to the last period". */
const withoutDictDz = (name: string) => name.replace(/\.dict\.dz$/i, "");

/** The name of the file chosen for `wanted` among files of these names. */
const chosen = (wanted: string, ...names: string[]) =>
  findByBaseName(
    wanted,
    names.map((name) => ({ name })),
    withoutDictDz,
  )?.name ?? null;

describe("findByBaseName()", () => {
  it("gives the file whose base name, as the caller takes it, is the wanted one", () => {
    expect(chosen("en.ru", "en.dict.dz", "en.ru.dict.dz")).toBe(
      "en.ru.dict.dz",
    );
  });

  it("ignores case (OPEN-15)", () => {
    expect(chosen("en", "EN.DICT.DZ")).toBe("EN.DICT.DZ");
  });

  it("gives none when no base name is the wanted one", () => {
    expect(chosen("en", "de.dict.dz", "en.ru.dict.dz")).toBeNull();
  });

  it("prefers the base name that is equal in case (OPEN-15)", () => {
    // "EN.dict.dz" comes first by code points and in the list.
    expect(chosen("en", "EN.dict.dz", "en.dict.dz")).toBe("en.dict.dz");
  });

  it("takes the first by code points when none is equal in case (OPEN-15)", () => {
    expect(chosen("en", "En.dict.dz", "EN.dict.dz")).toBe("EN.dict.dz");
  });
});

describe("byCodePoints()", () => {
  it("orders by code points, not by UTF-16 units, beyond the BMP", () => {
    // U+1F600 is written with units that are below U+FF41.
    expect(["\u{1f600}", "\uff41"].toSorted(byCodePoints)).toEqual([
      "\uff41",
      "\u{1f600}",
    ]);
  });

  it("puts a name before the longer names that start with it", () => {
    const names = ["en.dict.dz", "en.dict", "en.dict.dz"];
    expect(names.toSorted(byCodePoints)).toEqual([
      "en.dict",
      "en.dict.dz",
      "en.dict.dz",
    ]);
    expect(byCodePoints("en", "en.ru")).toBeLessThan(0);
    expect(byCodePoints("en.ru", "en")).toBeGreaterThan(0);
  });
});
