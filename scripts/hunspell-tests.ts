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
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { fetchErrorReason } from "./fetch-error.ts";
import { hunspellTests, type HunspellTestList } from "./hunspell/tests-list.ts";

/** The SHA-256 of `bytes` in lower case hex, as the list writes it. */
function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Whether the file at `path` exists and has the sum `expected`. */
function isCached(path: string, expected: string): boolean {
  return existsSync(path) && sha256(readFileSync(path)) === expected;
}

/** Asks for one URL, until `signal` gives the request up. */
type Download = (url: string, signal: AbortSignal) => Promise<Response>;

/** How the files are downloaded. */
export interface DownloadOptions {
  /** How one URL is asked for: by `fetch`, unless a test gives its own way. */
  download?: Download;
  /** Waits for so many milliseconds. */
  pause?: (ms: number) => Promise<void>;
  /** The pauses between the tries of one file, so one fewer than the tries. */
  pausesMs?: readonly number[];
  /** The limit of one try, its body included. */
  timeoutMs?: number;
}

/** Five tries of each file, which end after 15 seconds of pauses. */
const PAUSES_MS = [1000, 2000, 4000, 8000];

/**
 * The limit of one try. `fetch` alone waits minutes for a silent server, so
 * that five tries would outlast the job of CI, which then names no file.
 */
const TIMEOUT_MS = 10_000;

/** Whether `status` tells of a failure that may be gone at the next try. */
function isTemporary(status: number): boolean {
  return status === 429 || status >= 500;
}

/** The codes of a lost connection: those of Node, then those of its `fetch`. */
const LOST_CONNECTION_CODES = new Set([
  "EAI_AGAIN",
  "ECONNABORTED",
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTDOWN",
  "EHOSTUNREACH",
  "ENETDOWN",
  "ENETUNREACH",
  "ENOTFOUND",
  "EPIPE",
  "ETIMEDOUT",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_SOCKET",
]);

/**
 * Whether a request rejected with `error` because the connection was lost or
 * the limit of the try ran out, and not for a reason that stays, such as a bad
 * certificate or endless redirects.
 */
function isLostConnection(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === "TimeoutError") return true;
  const { code }: NodeJS.ErrnoException = (error.cause ?? error) as Error;
  return code !== undefined && LOST_CONNECTION_CODES.has(code);
}

/** Why one try of a download gave no bytes. */
interface Failure {
  message: string;
  /** Whether the next try may do better. */
  temporary: boolean;
  /** Holds the error that the request rejected with. */
  errorOptions?: ErrorOptions;
}

/** One try to download the bytes at `url`, which ends after `timeoutMs`. */
async function tryDownload(
  url: string,
  download: Download,
  timeoutMs: number,
): Promise<Uint8Array | Failure> {
  try {
    const response = await download(url, AbortSignal.timeout(timeoutMs));
    if (response.ok) return await response.bytes();
    return {
      message: `HTTP status ${response.status}`,
      temporary: isTemporary(response.status),
    };
  } catch (error) {
    return {
      message: fetchErrorReason(error),
      temporary: isLostConnection(error),
      errorOptions: { cause: error },
    };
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
    download = (address, signal) => fetch(address, { signal }),
    pause = (ms) => sleep(ms),
    pausesMs = PAUSES_MS,
    timeoutMs = TIMEOUT_MS,
  }: DownloadOptions,
): Promise<Uint8Array> {
  for (let tries = 1; ; tries += 1) {
    const result = await tryDownload(url, download, timeoutMs);
    if (result instanceof Uint8Array) return result;
    const failure = `${name}: ${result.message}`;
    if (!result.temporary) throw new Error(failure, result.errorOptions);
    const pauseMs = pausesMs[tries - 1];
    if (pauseMs === undefined) {
      throw new Error(`${failure} (tries: ${tries})`, result.errorOptions);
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
