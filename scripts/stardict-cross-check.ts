// The developer's cross-check of the StarDict fixtures against other
// implementations of the format (QA-25): pyglossary reads them, and its own
// dictionary of the word list is read here; python-idzip unpacks the dictzip
// files. It downloads the tools, so it is no part of the gate or of CI.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { gunzipSync } from "node:zlib";

import type { Source } from "./stardict/source.ts";

/** The tools, pinned; lxml is what pyglossary reads XDXF articles with. */
const PYGLOSSARY = "pyglossary==5.6.0";
const WITH = ["python-idzip==0.3.10", "lxml==6.2.1"];

/** An entry as `expected.json` states it. */
interface Expected {
  headword: string;
  synonyms: string[];
  types: string;
  texts: string[];
}

/** An entry as pyglossary reads it: the headword, then the synonyms. */
interface Read {
  words: string[];
  definition: string;
}

/** Throws unless `actual` equals `expected`, naming what was compared. */
function same(what: string, actual: unknown, expected: unknown): void {
  if (isDeepStrictEqual(actual, expected)) return;
  throw new Error(
    `${what}: expected ${JSON.stringify(expected)}, ` +
      `got ${JSON.stringify(actual)}`,
  );
}

/** Runs the Python side over `fixtures`, leaving its results in `work`. */
function runTools(fixtures: string, work: string): void {
  const script = fileURLToPath(
    new URL("./stardict-cross-check.py", import.meta.url),
  );
  const run = spawnSync(
    "uv",
    [
      ...["tool", "run", "--from", PYGLOSSARY],
      ...WITH.flatMap((tool) => ["--with", tool]),
      ...["python", "-I", script, fixtures, work],
    ],
    { stdio: "inherit" },
  );
  if (run.error) throw new Error("uv did not start", { cause: run.error });
  if (run.status !== 0) throw new Error("the Python side of the check failed");
}

/**
 * Holds one entry as pyglossary read it to the expected one. It shows articles
 * of one kind of text joined by lines; of the typed fields it makes HTML, in
 * which each content has to appear, in order.
 */
function sameEntry(where: string, read: Read, entry: Expected): void {
  same(`${where}, words`, read.words, [entry.headword, ...entry.synonyms]);
  if (where.startsWith("typed")) {
    let from = 0;
    entry.texts.forEach((text, index) => {
      // pyglossary renders XDXF, so only what follows the key is left as it
      // is, and embeds the sound of a `W` field.
      const type = entry.types[index];
      const shown =
        type === "W"
          ? Buffer.from(text).toString("base64")
          : type === "x"
            ? text.replace(/^<k>.*<\/k> /, "")
            : text;
      const at = read.definition.indexOf(shown, from);
      if (at < 0) same(`${where}, field ${index}`, read.definition, shown);
      from = at + shown.length;
    });
  } else {
    same(`${where}, article`, read.definition, entry.texts.join("\n"));
  }
}

/** Our fixtures, as pyglossary read them, against `expected.json`. */
function checkRead(fixtures: string, work: string): void {
  const expected = JSON.parse(
    readFileSync(join(fixtures, "expected.json"), "utf8"),
  ) as Record<string, { bookname: string; entries: Expected[] }>;
  const read = JSON.parse(
    readFileSync(join(work, "read.json"), "utf8"),
  ) as Record<string, { bookname: string; entries: Read[] }>;
  for (const [name, { bookname, entries }] of Object.entries(expected)) {
    const found = read[name];
    if (!found) throw new Error(`${name}: pyglossary read nothing`);
    same(`${name}, bookname`, found.bookname, bookname);
    same(`${name}, entries`, found.entries.length, entries.length);
    for (const entry of entries) {
      const match = found.entries.find(
        ({ words }) => words[0] === entry.headword,
      );
      if (!match) throw new Error(`${name}: no ${entry.headword}`);
      sameEntry(`${name}, ${entry.headword}`, match, entry);
    }
  }
}

/** The records of an `.idx` with 32-bit offsets, in its order. */
function records(
  idx: Buffer,
): { headword: string; offset: number; size: number }[] {
  const found = [];
  let at = 0;
  while (at < idx.length) {
    const end = idx.indexOf(0, at);
    found.push({
      headword: idx.toString("utf8", at, end),
      offset: idx.readUInt32BE(end + 1),
      size: idx.readUInt32BE(end + 5),
    });
    at = end + 9;
  }
  return found;
}

/**
 * The dictionary pyglossary wrote from the word list, against the list and the
 * order of our `.idx` and `.syn`.
 */
function checkWritten(fixtures: string, work: string): void {
  const { words } = JSON.parse(
    readFileSync(join(fixtures, "source/words.json"), "utf8"),
  ) as Source;
  const written = join(work, "written/pyglossary");
  const dict = readFileSync(`${written}.dict`);
  const theirs = records(readFileSync(`${written}.idx`));
  const ours = records(readFileSync(join(fixtures, "plain.idx")));
  same(
    "the order of the .idx",
    theirs.map(({ headword }) => headword),
    ours.map(({ headword }) => headword),
  );
  // Its records number the entries by that order, so the bytes are the same.
  same(
    "the .syn",
    readFileSync(`${written}.syn`),
    readFileSync(join(fixtures, "plain.syn")),
  );
  for (const { headword, definition, repeat = 1 } of words) {
    const record = theirs.find((found) => found.headword === headword);
    if (!record) throw new Error(`pyglossary wrote no ${headword}`);
    const end = record.offset + record.size;
    same(
      `the article pyglossary wrote for ${headword}`,
      dict.toString("utf8", record.offset, end),
      definition.repeat(repeat),
    );
  }
}

/** Our dictzip files, as idzip unpacked them, against gzip's reading. */
function checkDictzip(fixtures: string, work: string): void {
  for (const name of ["compressed.dict", "compressed.syn"]) {
    const packed = readFileSync(join(fixtures, `${name}.dz`));
    same(
      `${name}.dz as idzip unpacks it`,
      readFileSync(join(work, name)),
      gunzipSync(packed),
    );
  }
}

const fixtures = fileURLToPath(
  new URL("../tests/fixtures/stardict/", import.meta.url),
);
const work = mkdtempSync(join(tmpdir(), "quinoa-stardict-check-"));
try {
  mkdirSync(join(work, "written"));
  runTools(fixtures, work);
  checkRead(fixtures, work);
  checkWritten(fixtures, work);
  checkDictzip(fixtures, work);
  console.log("pyglossary and python-idzip agree with the StarDict fixtures.");
} finally {
  rmSync(work, { recursive: true, force: true });
}
