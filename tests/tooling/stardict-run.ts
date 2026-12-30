// Runs the generator of the StarDict fixtures (QA-25) over tiny word lists in
// temporary directories, for its tests.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach } from "vitest";

import { writeStarDictFixtures } from "../../scripts/stardict-fixtures.ts";
import { writeTree } from "./fixture-tree.ts";

/** The temporary directories of the running test. */
const temporary: string[] = [];

afterEach(() => {
  for (const directory of temporary.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

/** A new temporary directory, removed after the test. */
export function temporaryDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "quinoa-stardict-"));
  temporary.push(directory);
  return directory;
}

/**
 * Runs the generator over a made-up word list, whose sections that `source`
 * leaves out are empty, and returns a reader of the files it wrote.
 */
export function generate(source: object): (name: string) => Buffer {
  const directory = temporaryDirectory();
  const output = join(directory, "output");
  writeTree(join(directory, "source"), {
    "words.json": JSON.stringify({
      words: [],
      typed: [],
      shared: [],
      ...source,
    }),
  });
  writeStarDictFixtures(join(directory, "source"), output);
  return (name) => readFileSync(join(output, name));
}

/** The bytes of a binary literal, one byte per character. */
export function bytes(literal: string): Buffer {
  return Buffer.from(literal, "latin1");
}

/** Two words, whose articles are 3 and 1 bytes of plain text. */
export const two = [
  { headword: "ab", definition: "xyz" },
  { headword: "cd", definition: "q" },
];
