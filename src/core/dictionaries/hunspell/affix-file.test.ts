// How an .aff is read, apart from its rules: encoding, flags, aliases, the output
// conversion and what counts as damage (DICT-21, DICT-24).
import { describe, expect, it } from "vitest";
import { hunspellFiles } from "../../testing/hunspell-files.ts";

const { formsIn, formsOf, open, entriesOf } = hunspellFiles({
  encode: (text) => new TextEncoder().encode(text),
  decoder: (label) => new TextDecoder(label),
});

/** The bytes of a text with one character for each byte. */
const bytes = (literal: string) =>
  Uint8Array.from(literal, (character) => character.charCodeAt(0));

/** The forms of the only entry of a .dic, both files written in bytes. */
async function formsOfBytes(aff: string, line: string) {
  const [entry] = await entriesOf(bytes(aff), bytes(`1\n${line}`));
  return [entry!.word, ...formsIn(open(bytes(aff)), entry!)];
}

describe("the encoding of an .aff and its .dic", () => {
  it.each([
    { set: "UTF-8", byte: "\xd0\xb6", letter: "ж" },
    { set: "ISO8859-2", byte: "\xb1", letter: "ą" },
    { set: "ISO8859-10", byte: "\xb1", letter: "ą" },
    { set: "ISO8859-15", byte: "\xbd", letter: "œ" },
    { set: "KOI8-R", byte: "\xd6", letter: "ж" },
    { set: "KOI8-U", byte: "\xa4", letter: "є" },
    { set: "cp1251", byte: "\xe6", letter: "ж" },
    { set: "microsoft-cp1251", byte: "\xe6", letter: "ж" },
    { set: "TIS620-2533", byte: "\xa1", letter: "ก" },
  ])("is the one that SET $set names", async ({ set, byte, letter }) => {
    const aff = `# ${byte}\nSET ${set}\nSFX A Y 1\nSFX A 0 ${byte} [${byte}]\n`;

    expect(await formsOfBytes(aff, `m${byte}/A`)).toEqual([
      `m${letter}`,
      `m${letter}${letter}`,
    ]);
  });

  it("is ISO 8859-1 when there is no SET", async () => {
    const aff = "SFX A Y 1\nSFX A 0 \xe9 .\n";

    expect(await formsOfBytes(aff, "m\xe9/A")).toEqual(["mé", "méé"]);
  });

  it("does not hide the first line behind a byte order mark", async () => {
    const mark = "\xef\xbb\xbf";

    expect(
      await formsOfBytes(`${mark}FULLSTRIP\r\nSFX A Y 1\r\nSFX A a b a`, "a/A"),
    ).toEqual(["a", "b"]);
  });
});

describe("an .aff is damaged", () => {
  it.each([
    { damage: "an unknown encoding", aff: "\nSET ISCII-DEVANAGARI", line: 2 },
    { damage: "a SET without a value", aff: "SET", line: 1 },
    { damage: "an unknown kind of flags", aff: "SET UTF-8\nFLAG x", line: 2 },
    { damage: "a FLAG without a value", aff: "FLAG ", line: 1 },
    { damage: "a rule table without its size", aff: "\nSFX A Y", line: 2 },
    { damage: "a rule table of no size", aff: "PFX A Y 0\n", line: 1 },
    { damage: "a table whose size is no number", aff: "SFX A Y x", line: 1 },
    { damage: "a rule without an affix", aff: "SFX A Y 1\nSFX A 0", line: 2 },
    {
      damage: "a rule of another flag",
      aff: "SFX A Y 2\nSFX A 0 s .\nSFX B 0 s .",
      line: 3,
    },
    {
      damage: "fewer rules than the table says",
      aff: "SFX A Y 2\nSFX A 0 s .",
      line: 3,
    },
    {
      damage: "a condition that is too long",
      aff: `SFX A Y 1\nSFX A 0 s ${"[ab]".repeat(256)}`,
      line: 2,
    },
    { damage: "aliases without their number", aff: "AF\nAF A", line: 1 },
    { damage: "fewer aliases than it says", aff: "AF 2\nAF A\nTRY a", line: 3 },
    { damage: "a conversion to nothing", aff: "OCONV 1\nOCONV a", line: 2 },
  ])("by $damage", ({ aff, line }) => {
    expect(() => open(aff)).toThrow(
      expect.objectContaining({
        name: "DamagedHunspell",
        message: expect.stringContaining(`Line ${line} of the .aff`),
      }),
    );
  });
});

describe("the output conversion of OCONV", () => {
  const rules = `
SFX A Y 1
SFX A 0 n .
`;

  it("changes the forms, by the longest pattern at each place", async () => {
    const aff = `SET UTF-8
OCONV 4 # comment
OCONV a A
OCONV aa Â
OCONV b\tb_
OCONV n. !
${rules}`;

    expect(await formsOf(aff, "taaabu./A")).toEqual(["tÂAb u.n"]);
  });

  it("tells a form from the word by what both become", async () => {
    const aff = `OCONV 2\nOCONV n x\nOCONV nn x\n${rules}`;

    expect(await formsOf(aff, "ton/A")).toEqual([]);
    expect(await formsOf(aff, "to/A")).toEqual(["tox"]);
  });

  it.each([
    { word: "ab", form: "[b]" },
    { word: "nab", form: "nab]" },
    // The longer pattern is no match here, so the shorter one is tried.
    { word: "ba", form: "ba]" },
    { word: "a", form: "whole" },
  ])("has _ for the start and the end, as in $word", async (made) => {
    const aff = `OCONV 3
OCONV _a [
OCONV n_ ]
OCONV _an_ whole
${rules}`;

    expect(await formsOf(aff, `${made.word}/A`)).toEqual([made.form]);
  });
});

describe("the flags of the rules", () => {
  it("have two characters with FLAG long", async () => {
    const aff = `
FLAG long
NEEDAFFIX Xx
SFX a1 Y 1
SFX a1 0 er/s1Xx .
SFX s1 Y 1
SFX s1 0 s .
SFX 1s Y 1
SFX 1s 0 wrong .
`;

    expect(await formsOf(aff, "bak/a1s1")).toEqual(["bakers", "baks"]);
  });

  it("are numbers with FLAG num", async () => {
    const aff = `
FLAG num
NEEDAFFIX 1
SFX 12 Y 1
SFX 12 0 er/65535,1 .
SFX 65535 Y 1
SFX 65535 0 s .
SFX 2 Y 1
SFX 2 0 wrong .
`;

    expect(await formsOf(aff, "bak/012,0,70000,65535")).toEqual([
      "bakers",
      "baks",
    ]);
  });

  it.each([
    { set: "UTF-8", letter: "é" },
    { set: "ISO8859-1", letter: "\xe9" },
  ])(
    "are characters of UTF-8 with FLAG UTF-8, whatever SET $set says",
    async ({ set, letter }) => {
      /** The UTF-8 bytes of the text, a character for each of them. */
      const encode = (text: string) =>
        String.fromCharCode(...new TextEncoder().encode(text));
      const [first, second, third] = ["ж", "д", "𝄞"].map(encode);
      const word = set === "UTF-8" ? encode(letter) : letter;
      const aff = `
SET ${set}
FLAG UTF-8
NEEDAFFIX ${third}
SFX ${first} Y 1
SFX ${first} 0 ${word}/${second}${third} .
SFX ${second} Y 1
SFX ${second} 0 s .
`;

      expect(await formsOfBytes(aff, `caf${word}/${first}${second}`)).toEqual([
        "café",
        "caféés",
        "cafés",
      ]);
    },
  );

  it("are named by their number with AF, in the .dic and the rules", async () => {
    const aff = `
NEEDAFFIX X
SFX A Y 1
SFX A 0 er/2 .
SFX S Y 1
SFX S 0 s .
AF 2 # comment
AF AS
AF SX # comment
`;

    expect(await formsOf(aff, "bak/1")).toEqual(["bakers", "baks"]);
    expect(await formsOf(aff, "bak/3")).toEqual([]);
  });

  it("do nothing when no rule has them", async () => {
    const aff = "SFX A Y 1\nSFX A 0 s/Q .";

    expect(await formsOf(aff, "gate/ZA")).toEqual(["gates"]);
  });

  it("can be a slash too", async () => {
    const aff = "SFX A Y 1\nSFX A 0 s/Q/ .\nSFX / Y 1\nSFX / 0 h";

    expect(await formsOf(aff, "gate/A")).toEqual(["gates", "gatesh"]);
  });
});
