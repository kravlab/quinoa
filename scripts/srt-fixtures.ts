// Writes the SRT fixtures of QA-22 from the source texts, which were written
// for the project, so that no third party's data is committed (QA-20).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import iconv from "iconv-lite";

/** The time of a Cue in the form of SRT, from milliseconds. */
function time(milliseconds: number): string {
  const clock = new Date(milliseconds).toISOString().slice(11, 23);
  return clock.replace(".", ",");
}

/** The SRT file of `lines`: a Cue of 2.5 s every 3 s, the first at 1 s. */
function srt(lines: string[]): string {
  return lines
    .map((line, index) => {
      const start = 1000 + index * 3000;
      const times = `${time(start)} --> ${time(start + 2500)}`;
      const text = line.replaceAll("|", "\r\n");
      return `${index + 1}\r\n${times}\r\n${text}\r\n`;
    })
    .join("\r\n");
}

/** The Cues of a short fixture, of the 1 to 3 that QA-22 allows. */
const SHORT = 2;

/** One SRT file of the fixtures. */
export interface SrtFixture {
  /** The file name, which also names the language, length and encoding. */
  name: string;
  language: string;
  /** A short fixture holds the first Cues only. */
  length: "short" | "ordinary";
  /** The label that `TextDecoder` takes. */
  encoding: string;
  /** Whether the file starts with a byte order mark. */
  bom: boolean;
}

/** The legacy encodings of each language, besides the Unicode ones (QA-22). */
const LEGACY: Record<string, string[]> = {
  cs: ["windows-1250"],
  pl: ["windows-1250"],
  ru: ["windows-1251", "koi8-r"],
  fr: ["windows-1252"],
  de: ["windows-1252"],
  ja: ["shift_jis"],
  "zh-hans": ["gbk"],
  "zh-hant": ["big5"],
  ko: ["euc-kr"],
};

/** The encodings that every language has, with and without a mark. */
const UNICODE = ["utf-8", "utf-16le", "utf-16be"];

/** Every file that the generator writes. */
export const srtFixtures: SrtFixture[] = Object.entries(LEGACY).flatMap(
  ([language, legacy]) =>
    (["short", "ordinary"] as const).flatMap((length) =>
      [
        ...UNICODE.flatMap((encoding) => [
          { encoding, bom: false },
          { encoding, bom: true },
        ]),
        ...legacy.map((encoding) => ({ encoding, bom: false })),
      ].map(({ encoding, bom }) => ({
        name: `${language}.${length}.${encoding}${bom ? "-bom" : ""}.srt`,
        language,
        length,
        encoding,
        bom,
      })),
    ),
);

/** The files of the fixture directory, so that a test can hold it to them. */
export const srtFixtureNames: string[] = srtFixtures.map(({ name }) => name);

/**
 * Throws unless the file at `path` decodes strictly into `text`, which also
 * catches the `?` that iconv-lite writes for a character an encoding lacks.
 */
function verify(path: string, encoding: string, text: string): void {
  const decoder = new TextDecoder(encoding, { fatal: true });
  const bytes = readFileSync(path);
  let decoded: string;
  try {
    decoded = decoder.decode(bytes);
  } catch (cause) {
    // The error of the decoder says nothing about which file it read.
    throw new Error(`${path} is not valid ${encoding}`, { cause });
  }
  if (decoded !== text) {
    throw new Error(`${path} does not decode into its source text`);
  }
}

/**
 * Writes every fixture into `outputDirectory` from the texts in
 * `sourceDirectory`, replacing what is there. A source holds one Cue per line,
 * with `|` for a line break inside it.
 */
export function writeSrtFixtures(
  sourceDirectory: string,
  outputDirectory: string,
): void {
  mkdirSync(outputDirectory, { recursive: true });
  for (const { name, language, length, encoding, bom } of srtFixtures) {
    const source = readFileSync(
      join(sourceDirectory, `${language}.txt`),
      "utf8",
    );
    const lines = source.trimEnd().split("\n");
    const text = srt(length === "short" ? lines.slice(0, SHORT) : lines);
    const path = join(outputDirectory, name);
    writeFileSync(path, iconv.encode(text, encoding, { addBOM: bom }));
    verify(path, encoding, text);
  }
}

// Only a direct run writes into the repository; an import, as by the test, must
// not. Node 22 has no `import.meta.main` yet.
if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  const directory = fileURLToPath(
    new URL("../tests/fixtures/srt/", import.meta.url),
  );
  writeSrtFixtures(join(directory, "source"), directory);
}
