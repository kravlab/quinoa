// How a .dic is read (DICT-21) and what counts as damage of it (DICT-24).
import { describe, expect, it } from "vitest";
import { hunspellFiles } from "../../testing/hunspell-files.ts";

/** Text as UTF-8. */
const encode = (text: string) => new TextEncoder().encode(text);

const { entriesOf } = hunspellFiles({
  encode,
  decoder: (label) => new TextDecoder(label),
});

/** The words of a .dic with these lines, for an .aff that says only UTF-8. */
const wordsOf = async (...lines: string[]) =>
  (await entriesOf("SET UTF-8", ["9", ...lines].join("\n"))).map(
    ({ word, flags }) => [word, flags.join("")],
  );

describe("the entries of a .dic", () => {
  it("are the same wherever the chunks are cut", async () => {
    const dic = encode("\ufeff3\r\nкот/AB\r\n\r\n𝄞\r\nend/C");
    const entries = [
      { word: "кот", flags: ["A", "B"] },
      { word: "𝄞", flags: [] },
      { word: "end", flags: ["C"] },
    ];

    expect(await entriesOf("SET UTF-8", dic)).toEqual(entries);
    expect(
      await entriesOf(
        "SET UTF-8",
        ...Array.from(dic, (byte) => Uint8Array.of(byte)),
      ),
    ).toEqual(entries);
  });

  it("leave out the morphological fields", async () => {
    expect(
      await wordsOf(
        "one/AB\tpo:num",
        "two/A po:num is:pl",
        "in front  po:adv",
        "at 10:30\t[old style] po:x",
        "a: b/A",
        "\tpo:noun",
      ),
    ).toEqual([
      ["one", "AB"],
      ["two", "A"],
      ["in front", ""],
      ["at 10:30", ""],
      ["a: b", "A"],
    ]);
  });

  it("have a slash in the word when it is escaped or first", async () => {
    expect(
      await wordsOf("km\\/h/A", "/etc/B", "/", "a\\/b\\/c", "a/B/C"),
    ).toEqual([
      ["km/h", "A"],
      ["/etc", "B"],
      ["/", ""],
      ["a/b/c", ""],
      ["a", "B/C"],
    ]);
  });
});

describe("a .dic is damaged", () => {
  it.each(["", "one\ntwo", "0\none", "-2\none", "10000000\none"])(
    "when it does not start with a number of words, as %j",
    async (dic) => {
      await expect(entriesOf("", dic)).rejects.toMatchObject({
        name: "DamagedHunspell",
        message: expect.stringContaining("Line 1 of the .dic"),
      });
    },
  );

  it("when it has not even a tenth of the many words it says", async () => {
    const words = "\nword".repeat(1_000);

    expect(await entriesOf("", `10000${words}`)).toHaveLength(1_000);
    await expect(entriesOf("", `10001${words}`)).rejects.toMatchObject({
      name: "DamagedHunspell",
    });
    expect(await entriesOf("", "8192\nword")).toHaveLength(1);
  });
});
