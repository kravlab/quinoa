// The files the generator of the StarDict fixtures (QA-25) writes. The expected
// bytes are written by hand from the format of StarDict and of dictzip.
import { constants, gunzipSync, inflateRawSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { bytes, generate, two } from "./stardict-run.ts";

describe("the StarDict fixture generator", () => {
  it("writes .idx records of a word, a 32-bit offset and a size", () => {
    const read = generate({ words: two });

    expect(read("plain.idx")).toEqual(
      bytes("ab\0\0\0\0\0\0\0\0\x03cd\0\0\0\0\x03\0\0\0\x01"),
    );
  });

  it("sorts .idx ignoring the case of ASCII letters, then by bytes", () => {
    const words = ["É", "é", "b", "a", "B", "_"].map((headword) => ({
      headword,
      definition: "",
    }));
    const read = generate({ words });
    const idx = read("plain.idx").toString("utf8");

    // "_" is below the lower-case letters that A to Z are compared as; "É" and
    // "é" differ outside ASCII, so their bytes decide.
    expect(idx.match(/[^\0]+/g)).toEqual(["_", "a", "B", "b", "É", "é"]);
  });

  it("writes the articles into .dict and describes them in .ifo", () => {
    const read = generate({ words: two });

    expect(read("plain.dict")).toEqual(bytes("xyzq"));
    // Each record of the .idx takes 3 bytes of the word and 8 of the numbers.
    expect(read("plain.ifo").toString("utf8")).toBe(
      "StarDict's dict ifo file\nversion=2.4.2\n" +
        "bookname=Quinoa fixture: plain text\nwordcount=2\n" +
        "idxfilesize=22\nsametypesequence=m\n",
    );
  });

  it("writes .syn records that point at an entry's place in .idx", () => {
    const read = generate({
      words: [
        { headword: "cd", definition: "q", synonyms: ["b"] },
        { headword: "ab", definition: "x", synonyms: ["zz", "Ac"] },
      ],
    });

    // "ab" is entry 0 of the .idx and "cd" entry 1; the synonyms are sorted as
    // the headwords are.
    expect(read("plain.syn")).toEqual(
      bytes("Ac\0\0\0\0\0b\0\0\0\0\x01zz\0\0\0\0\0"),
    );
    expect(read("plain.ifo").toString("utf8")).toContain(
      "\nwordcount=2\nsynwordcount=3\n",
    );
  });

  it("writes 64-bit offsets into the gzipped .idx of version 3.0.0", () => {
    const read = generate({ words: two });

    // The articles are "/ab/\0xyz" and "/cd/\0q", of 8 and 6 bytes.
    expect(gunzipSync(read("compressed.idx.gz"))).toEqual(
      bytes(
        "ab\0\0\0\0\0\0\0\0\0\0\0\0\x08" + "cd\0\0\0\0\0\0\0\0\x08\0\0\0\x06",
      ),
    );
    expect(read("compressed.ifo").toString("utf8")).toBe(
      "StarDict's dict ifo file\nversion=3.0.0\n" +
        "bookname=Quinoa fixture: compressed\nwordcount=2\n" +
        "idxfilesize=30\nidxoffsetbits=64\nsametypesequence=tm\n",
    );
  });

  it("packs .dict and .syn of the compressed dictionary for gzip", () => {
    const read = generate({
      words: [{ headword: "ab", definition: "xyz", synonyms: ["cd"] }],
    });

    expect(gunzipSync(read("compressed.dict.dz"))).toEqual(bytes("/ab/\0xyz"));
    expect(gunzipSync(read("compressed.syn.dz"))).toEqual(
      bytes("cd\0\0\0\0\0"),
    );
  });

  it("splits .dict.dz into chunks that unpack one by one", () => {
    const definition = "x".repeat(5000);
    const read = generate({ words: [{ headword: "ab", definition }] });
    const packed = read("compressed.dict.dz");

    // The header of gzip with its flag of an extra field, then that field: its
    // length, the subfield "RA" and its length, version 1, the length of a
    // chunk and the number of chunks, then the packed length of each.
    expect(packed.subarray(0, 4)).toEqual(bytes("\x1f\x8b\x08\x04"));
    expect(packed.readUInt16LE(10)).toBe(16);
    expect(packed.subarray(12, 14).toString()).toBe("RA");
    expect([14, 16, 18, 20].map((at) => packed.readUInt16LE(at))).toEqual([
      12, 1, 2048, 3,
    ]);
    let start = 28;
    const chunks = [22, 24, 26].map((at) => {
      const chunk = packed.subarray(start, (start += packed.readUInt16LE(at)));
      // A full flush ends a chunk, so that the next one needs nothing of it.
      expect(chunk.subarray(-4)).toEqual(bytes("\0\0\xff\xff"));
      return inflateRawSync(chunk, { finishFlush: constants.Z_SYNC_FLUSH });
    });
    expect(chunks.map(({ length }) => length)).toEqual([2048, 2048, 909]);
    expect(Buffer.concat(chunks).toString()).toBe(`/ab/\0${definition}`);
    // The empty last block of the stream, the checksum and the length.
    expect(packed.length - start).toBe(10);
  });

  it("names each field's type where no sametypesequence does", () => {
    const fields = [
      { type: "m", text: "x" },
      { type: "W", text: "y\0z" },
      { type: "h", text: "<i>q</i>" },
    ];
    const read = generate({ typed: [{ headword: "ab", fields }] });

    // A lower-case type ends its field with a zero byte; an upper-case one
    // gives the size first, so its field may hold a zero.
    expect(read("typed.dict")).toEqual(bytes("mx\0W\0\0\0\x03y\0zh<i>q</i>\0"));
    expect(read("typed.ifo").toString("utf8")).toBe(
      "StarDict's dict ifo file\nversion=3.0.0\n" +
        "bookname=Quinoa fixture: typed fields\nwordcount=1\n" +
        "idxfilesize=11\n",
    );
  });

  it("writes an article once for the headwords that share it", () => {
    const read = generate({
      shared: [
        { headwords: ["colour", "color"], html: "<b>x</b>" },
        { headwords: ["axe", "ax"], html: "yy" },
      ],
    });

    expect(read("shared.dict")).toEqual(bytes("<b>x</b>yy"));
    // The entries of the .idx, which is sorted, point back and forth.
    expect(read("shared.idx")).toEqual(
      bytes(
        "ax\0\0\0\0\x08\0\0\0\x02axe\0\0\0\0\x08\0\0\0\x02" +
          "color\0\0\0\0\0\0\0\0\x08colour\0\0\0\0\0\0\0\0\x08",
      ),
    );
    expect(read("shared.ifo").toString("utf8")).toContain(
      "\nwordcount=4\nidxfilesize=52\nsametypesequence=h\n",
    );
  });
});
