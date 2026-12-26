// Downloads the Hunspell tests/ files of QA-26 from a pinned commit into an
// ignored cache, so that no third party's data is committed (QA-20).
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { hunspellTests, type HunspellTestList } from "./hunspell/tests-list.ts";

/** The SHA-256 of `bytes` in lower case hex, as the list writes it. */
function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Whether the file at `path` exists and has the sum `expected`. */
function isCached(path: string, expected: string): boolean {
  return existsSync(path) && sha256(readFileSync(path)) === expected;
}

/**
 * Downloads into `directory` every file of `list` that it does not already
 * hold with the right sum, and removes whatever the list does not name, so that
 * no suite reads a file of an older list. Returns how many it downloaded.
 */
export async function downloadHunspellTests(
  list: HunspellTestList,
  directory: string,
  download: (url: string) => Promise<Response> = fetch,
): Promise<number> {
  let downloaded = 0;
  mkdirSync(directory, { recursive: true });
  for (const name of readdirSync(directory)) {
    if (!Object.hasOwn(list.sha256, name)) {
      rmSync(join(directory, name), { recursive: true });
    }
  }
  for (const [name, sum] of Object.entries(list.sha256)) {
    if (isCached(join(directory, name), sum)) {
      continue;
    }
    const response = await download(
      `https://raw.githubusercontent.com/hunspell/hunspell/${list.commit}/tests/${name}`,
    );
    if (!response.ok) {
      throw new Error(`${name}: HTTP status ${response.status}`);
    }
    const bytes = await response.bytes();
    if (sha256(bytes) !== sum) {
      throw new Error(`${name}: the download has another SHA-256`);
    }
    // A run cut off mid-write must not leave a half file under the final name;
    // the next run removes the temporary one as unlisted.
    const partial = join(directory, `${name}.partial`);
    writeFileSync(partial, bytes);
    renameSync(partial, join(directory, name));
    downloaded += 1;
  }
  return downloaded;
}

// Only a direct run fills the repository's cache; an import, as by the test,
// must not.
if (import.meta.main) {
  const directory = fileURLToPath(
    new URL("../node_modules/.cache/hunspell-tests/", import.meta.url),
  );
  const downloaded = await downloadHunspellTests(hunspellTests, directory);
  const total = Object.keys(hunspellTests.sha256).length;
  console.log(`Hunspell tests: ${downloaded} of ${total} files downloaded`);
}
