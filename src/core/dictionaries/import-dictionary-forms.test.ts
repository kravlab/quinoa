// What the form-generation step makes of a Hunspell pair in an imported dictionary
// (DICT-21, DICT-22, DICT-29).
import { describe, expect, it } from "vitest";
import { FakePickedFile } from "../testing/fake-picked-file.ts";
import {
  numbering,
  startWithForms,
  type Words,
} from "../testing/import-with-forms.ts";

/**
 * Rules that make this many forms of punctuation alone of a word, by the flag:
 * numbers whose digits are marks. They need FULLSTRIP.
 */
function punctuation(flag: string, word: string, count: number): string {
  /** A string of punctuation marks that differs for every index. */
  const marks = (index: number) =>
    index.toString(8).replace(/\d/g, (digit) => "!?,;:-&*"[Number(digit)]!);
  const rules = Array.from(
    { length: count },
    (_, index) => `SFX ${flag} ${word} ${marks(index)} .\n`,
  );
  return `SFX ${flag} Y ${count}\n${rules.join("")}`;
}

describe("the forms of a Hunspell pair", () => {
  it("lead to every article of the Headword", async () => {
    const { ended, found } = startWithForms({
      articles: [["bank"], ["river"], ["bank"]],
      entries: ["bank/S"],
    });

    await ended;

    expect(found("banks")).toEqual(["bank: form", "bank: form"]);
  });

  it("come from entries that equal a Headword but for the case", async () => {
    const { ended, found } = startWithForms({
      articles: [["Café"]],
      entries: ["CAFÉ/S", "cafe/S"],
    });

    await ended;

    expect(found("cafés")).toEqual(["Café: form"]);
    // The entry without the accent is another word.
    expect(found("cafes")).toEqual([]);
  });

  it("have the secondary key too", async () => {
    const { ended, found } = startWithForms({
      articles: [["Café"]],
      entries: ["café/S"],
    });

    await ended;

    expect(found("cafes", "secondary")).toEqual(["Café: form"]);
  });

  it("are not made of an entry that only a synonym equals", async () => {
    const { ended, found } = startWithForms({
      articles: [["sofa", "couch"]],
      entries: ["couch/S"],
    });

    await ended;

    expect(found("couch")).toEqual(["sofa: synonym"]);
    expect(found("couchs")).toEqual([]);
  });

  it("are left out when nothing of them is left in the key", async () => {
    const { ended, found } = startWithForms({
      articles: [["run"]],
      aff: "FULLSTRIP\nSFX P Y 2\nSFX P run ! run\nSFX P 0 s .\n",
      entries: ["run/P"],
    });

    await ended;

    expect(found("runs")).toEqual(["run: form"]);
    expect(found("")).toEqual([]);
  });

  it("are the first 500 that the rules make of an entry (DICT-29)", async () => {
    const { ended, found } = startWithForms({
      articles: [["run"]],
      aff: numbering("N", 501),
      entries: ["run/N"],
    });

    await ended;

    expect(found("run1")).toEqual(["run: form"]);
    expect(found("run500")).toEqual(["run: form"]);
    expect(found("run501")).toEqual([]);
  });

  it("count once when several rules make them (DICT-29)", async () => {
    const { ended, found } = startWithForms({
      articles: [["run"]],
      aff: numbering("M", 300) + numbering("N", 501),
      entries: ["run/MN"],
    });

    await ended;

    expect(found("run500")).toEqual(["run: form"]);
    expect(found("run501")).toEqual([]);
  });

  it("are not fewer by those that are left out (DICT-29)", async () => {
    const { ended, found } = startWithForms({
      articles: [["run"]],
      aff: `FULLSTRIP\n${punctuation("P", "run", 500)}${numbering("N", 500)}`,
      entries: ["run/PN"],
    });

    await ended;

    expect(found("run500")).toEqual(["run: form"]);
  });

  it("count into the progress with the files they come from", async () => {
    const { pair, told, ended } = startWithForms({
      articles: [["run"]],
      entries: ["run/S"],
      change: { files: [new FakePickedFile("test", new Uint8Array(70))] },
    });
    expect([pair.aff.size, pair.dic.size]).toEqual([22, 8]);

    await ended;

    expect(told).toEqual([0.7, 0.92, 1]);
  });
});

describe("too many forms of a Hunspell pair (DICT-29)", () => {
  /** Words that differ only in the number in them. */
  const words = (name: string, count: number, flag = "") =>
    Array.from({ length: count }, (_, index) => `${name}${index}x${flag}`);

  /**
   * Imports a dictionary with 2,000 Headwords "word0x" and up. The flags A, B and
   * C give a word 100, 101 and 501 forms, "word0x1" and up.
   */
  const startLarge = (entries: readonly string[]) =>
    startWithForms({
      articles: words("word", 2000).map((word): Words => [word, `the ${word}`]),
      aff: numbering("A", 100) + numbering("B", 101) + numbering("C", 501),
      entries,
    });

  it("leave the dictionary without any, but with the other words", async () => {
    const { target, ended, found } = startLarge(words("word", 1000, "/B"));

    expect(await ended).toMatchObject({ reason: "too-many-forms" });

    expect(found("word0x1")).toEqual([]);
    expect(found("word0x")).toEqual(["word0x: headword"]);
    expect(found("the word0x")).toEqual(["word0x: synonym"]);
    expect(target.meta.get("without-forms")).toBe("too-many-forms");
    expect(target.state).toBe("committed");
  });

  it("are more than 100 for each entry, not 100", async () => {
    const { target, ended, found } = startLarge(words("word", 1000, "/A"));

    expect(await ended).toBeNull();

    expect(found("word999x100")).toEqual(["word999x: form"]);
    expect(target.meta.has("without-forms")).toBe(false);
  });

  it("are only those that are written", async () => {
    const { ended, found } = startWithForms({
      articles: [["run"]],
      aff: `FULLSTRIP\n${punctuation("P", "run", 101)}SFX S Y 1\nSFX S 0 s .\n`,
      entries: Array.from({ length: 1000 }, () => "run/PS"),
    });

    expect(await ended).toBeNull();

    expect(found("runs")).toEqual(["run: form"]);
  });

  it("are not found before the 1,000th entry", async () => {
    const { ended, found } = startLarge(words("word", 999, "/B"));

    expect(await ended).toBeNull();

    expect(found("word998x101")).toEqual(["word998x: form"]);
  });

  it("are found although the entries after them have few", async () => {
    const { ended } = startLarge([
      ...words("word", 1000, "/B"),
      ...words("word", 1000),
    ]);

    expect(await ended).toMatchObject({ reason: "too-many-forms" });
  });

  it("are not fewer by entries that no Headword has", async () => {
    // Counted as entries, the others would halve the average.
    const { ended } = startLarge([
      ...words("other", 1000),
      ...words("word", 1000, "/B"),
    ]);

    expect(await ended).toMatchObject({ reason: "too-many-forms" });
  });

  it("are not more by entries that no Headword has", async () => {
    // With 500 forms of each of the others, the average would be 192.
    const { ended } = startLarge([
      ...words("other", 300, "/C"),
      ...words("word", 1000, "/A"),
    ]);

    expect(await ended).toBeNull();
  });
});
