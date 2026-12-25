// Writes the StarDict fixtures of QA-25 from a word list written for the
// project, so that no third party's data is committed (QA-20). It is its own
// writer of the format and shares nothing with the importer it tests.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { brokenFiles } from "./stardict/broken.ts";
import { dictionaries } from "./stardict/dictionaries.ts";
import { expectedJson } from "./stardict/expected.ts";
import { dictionaryFiles } from "./stardict/format.ts";
import type { Source } from "./stardict/source.ts";

/**
 * Writes every fixture into `outputDirectory` from the word list in
 * `sourceDirectory`, replacing what is there.
 */
export function writeStarDictFixtures(
  sourceDirectory: string,
  outputDirectory: string,
): void {
  const source = JSON.parse(
    readFileSync(join(sourceDirectory, "words.json"), "utf8"),
  ) as Source;
  const all = dictionaries(source);
  const good = new Map(
    all.flatMap((dictionary) => [...dictionaryFiles(dictionary)]),
  );
  mkdirSync(outputDirectory, { recursive: true });
  for (const [name, bytes] of [...good, ...brokenFiles(good)]) {
    writeFileSync(join(outputDirectory, name), bytes);
  }
  writeFileSync(join(outputDirectory, "expected.json"), expectedJson(all));
}

// Only a direct run writes into the repository; an import, as by the test, must
// not.
if (import.meta.main) {
  const directory = fileURLToPath(
    new URL("../tests/fixtures/stardict/", import.meta.url),
  );
  writeStarDictFixtures(join(directory, "source"), directory);
}
