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
import { setTimeout } from "node:timers/promises";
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

/** How the files are downloaded. */
export interface DownloadOptions {
  /** Asks for one URL. */
  download?: (url: string) => Promise<Response>;
  /** Waits for so many milliseconds. */
  pause?: (ms: number) => Promise<void>;
  /** The pauses between the tries of one file, so one fewer than the tries. */
  pausesMs?: readonly number[];
}

/** Five tries of each file, which end after 15 seconds of pauses. */
const PAUSES_MS = [1000, 2000, 4000, 8000];

/** Whether `status` tells of a failure that may be gone at the next try. */
function isTemporary(status: number): boolean {
  return status === 429 || status >= 500;
}

/** Why one try of a download gave no bytes. */
interface Failure {
  message: string;
  /** Whether the next try may do better. */
  temporary: boolean;
  /** Holds the error of a lost connection, whose own cause tells the reason. */
  options?: ErrorOptions;
}

/**
 * One try to download the bytes at `url`. A `download` that rejects has lost
 * the connection.
 */
async function tryDownload(
  url: string,
  download: (url: string) => Promise<Response>,
): Promise<Uint8Array | Failure> {
  try {
    const response = await download(url);
    if (response.ok) return await response.bytes();
    return {
      message: `HTTP status ${response.status}`,
      temporary: isTemporary(response.status),
    };
  } catch (error) {
    const { message } = error as Error;
    return { message, temporary: true, options: { cause: error } };
  }
}

/**
 * The bytes at `url`, asked for again after a pause when the server fails only
 * for a moment. An error names the file `name`.
 */
async function downloadBytes(
  name: string,
  url: string,
  {
    download = fetch,
    pause = (ms) => setTimeout(ms),
    pausesMs = PAUSES_MS,
  }: DownloadOptions,
): Promise<Uint8Array> {
  for (let tries = 1; ; tries += 1) {
    const result = await tryDownload(url, download);
    if (result instanceof Uint8Array) return result;
    const failure = `${name}: ${result.message}`;
    if (!result.temporary) throw new Error(failure);
    const pauseMs = pausesMs[tries - 1];
    if (pauseMs === undefined) {
      throw new Error(`${failure} (tries: ${tries})`, result.options);
    }
    await pause(pauseMs);
  }
}

/**
 * Downloads into `directory` every file of `list` that it does not already
 * hold with the right sum, and removes whatever the list does not name, so that
 * no suite reads a file of an older list. Returns how many it downloaded.
 */
export async function downloadHunspellTests(
  list: HunspellTestList,
  directory: string,
  options: DownloadOptions = {},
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
    const bytes = await downloadBytes(
      name,
      `https://raw.githubusercontent.com/hunspell/hunspell/${list.commit}/tests/${name}`,
      options,
    );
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
