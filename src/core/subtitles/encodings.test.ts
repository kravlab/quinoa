// The accepted Subtitle encodings (SUB-1, SUB-39).
import { describe, expect, it } from "vitest";
import { ENCODING_GROUPS, findEncoding } from "./encodings.ts";

/** The groups and names as SUB-39 writes them. */
const RULE = [
  ["unicode", "UTF-8, UTF-16LE, UTF-16BE"],
  ["western-european", "windows-1252, ISO-8859-15, macintosh"],
  ["central-european", "windows-1250, ISO-8859-2"],
  [
    "cyrillic",
    "windows-1251, KOI8-R, KOI8-U, ISO-8859-5, IBM866, x-mac-cyrillic",
  ],
  ["greek", "windows-1253, ISO-8859-7"],
  ["chinese-simplified", "GBK, gb18030"],
  ["chinese-traditional", "Big5"],
  ["japanese", "Shift_JIS, EUC-JP, ISO-2022-JP"],
  ["korean", "EUC-KR"],
  ["arabic", "windows-1256, ISO-8859-6"],
  ["baltic", "windows-1257, ISO-8859-13, ISO-8859-4"],
  ["celtic", "ISO-8859-14"],
  ["hebrew", "windows-1255, ISO-8859-8-I, ISO-8859-8"],
  ["nordic", "ISO-8859-10"],
  ["romanian", "ISO-8859-16"],
  ["south-european", "ISO-8859-3"],
  ["thai", "windows-874"],
  ["turkish", "windows-1254"],
  ["vietnamese", "windows-1258"],
];

describe("ENCODING_GROUPS", () => {
  it("lists the groups and names of the rule in its order (SUB-39)", () => {
    expect(
      ENCODING_GROUPS.map(({ script, encodings }) => [
        script,
        encodings.join(", "),
      ]),
    ).toEqual(RULE);
  });

  // The 40 of the Standard without the two of SUB-1.
  it("holds 38 different names (SUB-1)", () => {
    const names = ENCODING_GROUPS.flatMap(({ encodings }) => [...encodings]);

    expect(new Set(names).size).toBe(38);
    expect(names).toHaveLength(38);
  });
});

describe("findEncoding()", () => {
  it.each([
    { name: "utf-8", encoding: "UTF-8" },
    { name: "shift_jis", encoding: "Shift_JIS" },
    { name: "GB18030", encoding: "gb18030" },
    { name: "Windows-1250", encoding: "windows-1250" },
  ])("finds $encoding for $name", ({ name, encoding }) => {
    expect(findEncoding(name)).toBe(encoding);
  });

  // A label of an accepted encoding is not its name.
  it.each(["x-user-defined", "replacement", "latin1", ""])(
    'gives null for "%s"',
    (name) => {
      expect(findEncoding(name)).toBeNull();
    },
  );
});
