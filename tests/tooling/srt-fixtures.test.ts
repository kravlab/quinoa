// The generator of the SRT fixtures (QA-22), run over tiny texts in a temporary
// directory, and the fixtures that are committed.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  srtFixtureNames,
  writeSrtFixtures,
} from "../../scripts/srt-fixtures.ts";
import { root, writeTree } from "./fixture-tree.ts";

/** Every language that has a source text. */
const languages = [
  ...["cs", "pl", "ru", "fr", "de"],
  ...["ja", "zh-hans", "zh-hant", "ko"],
];

/** Where the generator puts the fixtures that are committed. */
const committed = join(root, "tests/fixtures/srt");

/** The temporary directories of the running test. */
const temporary: string[] = [];

afterEach(() => {
  for (const directory of temporary.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

/** A new temporary directory, removed after the test. */
function temporaryDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "quinoa-srt-"));
  temporary.push(directory);
  return directory;
}

/**
 * Runs the generator over made-up sources and returns its output directory.
 * A language without a text in `texts` gets one that every encoding has.
 */
function generate(texts: Record<string, string> = {}): string {
  const directory = temporaryDirectory();
  const source = join(directory, "source");
  const output = join(directory, "output");
  writeTree(
    source,
    Object.fromEntries(
      languages.map((language) => [
        `${language}.txt`,
        texts[language] ?? "one\ntwo\n",
      ]),
    ),
  );
  writeSrtFixtures(source, output);
  return output;
}

describe("the SRT fixture generator", () => {
  it("writes a Cue every 3 s in a legacy encoding", () => {
    const output = generate({ ru: "Да\nНет\n" });

    expect(readFileSync(join(output, "ru.ordinary.windows-1251.srt"))).toEqual(
      // "Да" and "Нет" in windows-1251, the rest is ASCII.
      Buffer.from(
        "1\r\n00:00:01,000 --> 00:00:03,500\r\n\xc4\xe0\r\n\r\n" +
          "2\r\n00:00:04,000 --> 00:00:06,500\r\n\xcd\xe5\xf2\r\n",
        "latin1",
      ),
    );
  });

  it.each([
    ["utf-8", [0xef, 0xbb, 0xbf]],
    ["utf-16le", [0xff, 0xfe]],
    ["utf-16be", [0xfe, 0xff]],
  ])("writes %s with and without its byte order mark", (encoding, mark) => {
    const output = generate();
    const plain = readFileSync(join(output, `cs.short.${encoding}.srt`));
    const marked = readFileSync(join(output, `cs.short.${encoding}-bom.srt`));

    expect([...marked.subarray(0, mark.length)]).toEqual(mark);
    expect(marked.subarray(mark.length)).toEqual(plain);
  });

  it("writes only the first two Cues into a short fixture", () => {
    const output = generate({ cs: "one\ntwo\nthree\n" });

    expect(readFileSync(join(output, "cs.short.utf-8.srt"), "utf8")).toBe(
      "1\r\n00:00:01,000 --> 00:00:03,500\r\none\r\n\r\n" +
        "2\r\n00:00:04,000 --> 00:00:06,500\r\ntwo\r\n",
    );
  });

  it("breaks a line inside a Cue at each `|`", () => {
    const output = generate({ cs: "one|two|three\n" });

    expect(readFileSync(join(output, "cs.ordinary.utf-8.srt"), "utf8")).toBe(
      "1\r\n00:00:01,000 --> 00:00:03,500\r\none\r\ntwo\r\nthree\r\n",
    );
  });

  it("fails on a character the encoding lacks and names the file", () => {
    expect(() => generate({ fr: "日本\n" })).toThrow(
      "fr.short.windows-1252.srt",
    );
  });

  it("names the file that does not decode at all", () => {
    // iconv-lite encodes U+2400 in Big5 into bytes that the decoder rejects.
    expect(() => generate({ "zh-hant": "\u2400\n" })).toThrow(
      "zh-hant.short.big5.srt",
    );
  });
});

describe("SRT fixtures of the repository", () => {
  it("are exactly the files the generator script lists, and the sources", () => {
    expect(readdirSync(committed).sort()).toEqual(
      [...srtFixtureNames, "source"].sort(),
    );
  });

  it("are what the generator makes of the committed sources", () => {
    const output = temporaryDirectory();
    writeSrtFixtures(join(committed, "source"), output);

    const stale = srtFixtureNames.filter(
      (name) =>
        !readFileSync(join(committed, name)).equals(
          readFileSync(join(output, name)),
        ),
    );

    expect(stale).toEqual([]);
  });

  it("come from sources of at least 200 Cues", () => {
    const tooShort = languages.filter((language) => {
      const path = join(committed, "source", `${language}.txt`);
      return readFileSync(path, "utf8").trimEnd().split("\n").length < 200;
    });

    expect(tooShort).toEqual([]);
  });
});
