// The sets of StarDict fixtures (QA-25): the broken dictionaries, what
// expected.json states of the good ones, and the files that are committed.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { writeStarDictFixtures } from "../../scripts/stardict-fixtures.ts";
import { root } from "./fixture-tree.ts";
import { bytes, generate, temporaryDirectory, two } from "./stardict-run.ts";

/** Where the generator puts the fixtures that are committed. */
const committed = join(root, "tests/fixtures/stardict");

describe("the broken StarDict fixtures", () => {
  it("are each made by editing the bytes of a good one", () => {
    const read = generate({ words: two });

    expect(read("missing-dict.idx")).toEqual(read("plain.idx"));
    expect(() => read("missing-dict.dict")).toThrow("ENOENT");
    // Cut inside the numbers of the second record.
    expect(read("truncated-idx.idx")).toEqual(
      bytes("ab\0\0\0\0\0\0\0\0\x03cd\0\0\0\0"),
    );
    expect(read("truncated-idx.ifo")).toEqual(read("plain.ifo"));
    expect(read("wrong-wordcount.ifo").toString("utf8")).toContain(
      "\nwordcount=3\n",
    );
    expect(read("wrong-wordcount.idx")).toEqual(read("plain.idx"));
    expect(read("unsupported-version.ifo").toString("utf8")).toContain(
      "\nversion=2.4.1\n",
    );
    const whole = read("compressed.dict.dz");
    const cut = read("truncated-dictzip.dict.dz");
    expect(cut).toEqual(whole.subarray(0, cut.length));
    expect(() => gunzipSync(cut)).toThrow("unexpected end of file");
  });
});

describe("expected.json of the StarDict fixtures", () => {
  it("states what the good dictionaries hold", () => {
    const read = generate({
      words: [
        { headword: "ab", definition: "xy ", repeat: 2, synonyms: ["c"] },
      ],
      typed: [
        {
          headword: "d",
          synonyms: ["f", "e"],
          fields: [
            { type: "t", text: "t" },
            { type: "m", text: "m" },
          ],
        },
      ],
      shared: [{ headwords: ["g", "h"], html: "<i/>" }],
    });
    const expected: unknown = JSON.parse(
      read("expected.json").toString("utf8"),
    );

    const ab = { headword: "ab", synonyms: ["c"] };
    const share = { synonyms: [], types: "h", texts: ["<i/>"] };
    // Entries in the order of the word list, synonyms in that of the .syn.
    expect(expected).toEqual({
      plain: {
        bookname: "Quinoa fixture: plain text",
        entries: [{ ...ab, types: "m", texts: ["xy xy "] }],
      },
      compressed: {
        bookname: "Quinoa fixture: compressed",
        entries: [{ ...ab, types: "tm", texts: ["/ab/", "xy xy "] }],
      },
      typed: {
        bookname: "Quinoa fixture: typed fields",
        entries: [
          {
            headword: "d",
            synonyms: ["e", "f"],
            types: "tm",
            texts: ["t", "m"],
          },
        ],
      },
      shared: {
        bookname: "Quinoa fixture: shared articles",
        entries: [
          { headword: "g", ...share },
          { headword: "h", ...share },
        ],
      },
    });
  });
});

describe("StarDict fixtures of the repository", () => {
  it("are what the generator makes of the committed word list", () => {
    const output = temporaryDirectory();
    writeStarDictFixtures(join(committed, "source"), output);
    const names = readdirSync(output).sort();

    expect(readdirSync(committed).sort()).toEqual([...names, "source"].sort());
    const stale = names.filter(
      (name) =>
        !readFileSync(join(committed, name)).equals(
          readFileSync(join(output, name)),
        ),
    );
    expect(stale).toEqual([]);
  });

  it("hold the words that the examples of the lookup rules need", () => {
    const { words } = JSON.parse(
      readFileSync(join(committed, "source", "words.json"), "utf8"),
    ) as { words: { headword: string }[] };
    const headwords = words.map(({ headword }) => headword);

    // DICT-10 to DICT-18 and POP-1 to POP-4.
    expect(headwords).toEqual(
      expect.arrayContaining([
        ...["Polish", "polish", "o'clock", "don't", "homme", "il", "they"],
        ...["re", "email", "well", "known", "mother", "in", "law", "4th"],
        ...["Stra\u00dfe", "caf\u00e9", "nai\u0308ve", "mp3"],
      ]),
    );
    // Forms the lookup has to take apart or join, so no Headword has them.
    for (const form of ["e-mail", "well-known", "mother-in-law", "l'homme"]) {
      expect(headwords).not.toContain(form);
    }
  });
});
