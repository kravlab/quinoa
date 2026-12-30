// What is shown of a stored StarDict article, read through its format (DICT-5,
// POP-14).
import { describe, expect, it } from "vitest";
import { importTools } from "../../testing/import-tools.ts";
import { binary, uint32 } from "../../testing/stardict-files.ts";
import { dictionaryFormat } from "../dictionary-formats.ts";

/**
 * The contents of an article that is stored with these types and this body, a
 * binary literal; each as its type and its text.
 */
const contentsOf = (types: string, body: string) =>
  dictionaryFormat("stardict")
    .readContents(types, binary(body), importTools().decodeUtf8)
    .map(({ contentType, body }) => [contentType, body]);

describe("the contents of an article of stardict", () => {
  it.each(["m", "l", "t", "y", "h", "g", "x", "k", "w", "n"])(
    "have a text of the type %s",
    (type) => {
      expect(contentsOf(type, "xyz")).toEqual([[type, "xyz"]]);
    },
  );

  it("are its texts in their order, the last without a zero byte", () => {
    expect(contentsOf("tmm", "ab\0cd\0xyz")).toEqual([
      ["t", "ab"],
      ["m", "cd"],
      ["m", "xyz"],
    ]);
  });

  it.each([
    { what: "a sound", types: "tWm", body: `ab\0${uint32(3)}\0x\0xyz` },
    { what: "a picture", types: "tPm", body: `ab\0${uint32(2)}\0\0xyz` },
    { what: "a list of resources", types: "trm", body: "ab\0img:a\0xyz" },
    { what: "an unknown text", types: "tqm", body: "ab\0??\0xyz" },
    { what: "an unknown sized field", types: "tXm", body: "ab\0\0\0\0\0xyz" },
    { what: "a sound at the end", types: "tmW", body: "ab\0xyz\0\0\x01x" },
  ])("are without $what (POP-14)", ({ types, body }) => {
    expect(contentsOf(types, body)).toEqual([
      ["t", "ab"],
      ["m", "xyz"],
    ]);
  });

  it.each([
    { what: "a size that is cut off", types: "tWm", body: "ab\0\0\0\0" },
    { what: "a size beyond it", types: "tWm", body: `ab\0${uint32(9)}xyz` },
    {
      what: "the largest size",
      types: "tWm",
      body: `ab\0${uint32(0xffffffff)}xyz`,
    },
    {
      what: "a sound of fewer than 4 bytes at its end",
      types: "tW",
      body: "ab\0x",
    },
    { what: "fewer fields than types", types: "tmm", body: "ab" },
    // As fields.ts leaves the text before the fields that are not there.
    { what: "a zero byte at its end", types: "t", body: "ab\0" },
  ])("are what can be read of one with $what", ({ types, body }) => {
    expect(contentsOf(types, body)).toEqual([["t", "ab"]]);
  });

  it.each([
    { what: "without fields", types: "", body: "" },
    { what: "with an empty text", types: "m", body: "" },
    { what: "with nothing but empty texts", types: "tm", body: "\0" },
    { what: "with nothing but a sound", types: "W", body: "\0\x01x" },
  ])("are none of one $what", ({ types, body }) => {
    expect(contentsOf(types, body)).toEqual([]);
  });

  it("are decoded as UTF-8, with U+FFFD for what is not valid", () => {
    expect(contentsOf("tm", "\xc3\xa9t\xc3\xa9\0a\xffb")).toEqual([
      ["t", "\u00e9t\u00e9"],
      ["m", "a\ufffdb"],
    ]);
  });

  // As the articles of one batch come out of the .dict.
  it("are read from a body that is a part of a larger buffer", () => {
    const whole = binary(`zz${uint32(1)}xab\0cd`);
    const { readContents } = dictionaryFormat("stardict");

    const contents = readContents(
      "Wmm",
      whole.subarray(2),
      importTools().decodeUtf8,
    );

    expect(contents).toEqual([
      { contentType: "m", body: "ab" },
      { contentType: "m", body: "cd" },
    ]);
  });
});
