// The download of the Hunspell tests/ files (QA-26), run over made-up lists in
// temporary directories with a fake download, so that no test uses the network.
import { createHash } from "node:crypto";
import { linkSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import {
  downloadHunspellTests,
  type DownloadOptions,
} from "../../scripts/hunspell-tests.ts";
import { writeTree } from "./fixture-tree.ts";
import { temporaryDirectory } from "./stardict-run.ts";

/** A list of the made-up `files` (name to text), with their real sums. */
function listOf(files: Record<string, string>) {
  return {
    commit: "c0ffee",
    sha256: Object.fromEntries(
      Object.entries(files).map(([name, text]) => [
        name,
        createHash("sha256").update(text).digest("hex"),
      ]),
    ),
  };
}

/** A download that serves `files` (name to text) and records the URLs. */
function serving(files: Record<string, string>) {
  const urls: string[] = [];
  /** Records the URL and answers with the file of its last part. */
  const download = (url: string) => {
    urls.push(url);
    return Promise.resolve(new Response(files[url.split("/").at(-1) ?? ""]));
  };
  return { urls, download };
}

/**
 * A download that gives `answers` in turn, the last one again and again, and a
 * pause that takes no time. Both record their calls.
 */
function answering(...answers: (() => Response)[]) {
  let asked = 0;
  const download = vi.fn<(url: string) => Promise<Response>>(async () => {
    const answer = answers[Math.min(asked, answers.length - 1)];
    asked += 1;
    if (answer === undefined) throw new Error("the test gives no answer");
    return answer();
  });
  const pause = vi.fn<(ms: number) => Promise<void>>(async () => {});
  return { download, pause };
}

/** The text of the made-up file a.aff. */
const TEXT = "SET UTF-8\n";

/**
 * Downloads a.aff into a new cache from a server that gives `answers`. `run` is
 * the call, still to be awaited.
 */
function downloadOne(
  answers: (() => Response)[],
  options: DownloadOptions = {},
) {
  const cache = temporaryDirectory();
  const { download, pause } = answering(...answers);
  const run = downloadHunspellTests(listOf({ "a.aff": TEXT }), cache, {
    download,
    pause,
    ...options,
  });
  return { cache, download, pause, run };
}

/** The text of a.aff in `cache`. */
function cachedText(cache: string): string {
  return readFileSync(join(cache, "a.aff"), "utf8");
}

/** An answer with `status`, which is not OK. */
function failing(status: number) {
  return () => new Response("busy", { status });
}

/** The error of `fetch` for a request that failed with `code`. */
function fetchError(code: string, message: string) {
  const cause = Object.assign(new Error(message), { code });
  return new TypeError("fetch failed", { cause });
}

/** An answer with the whole of a.aff. */
const good = () => new Response(TEXT);

describe("downloadHunspellTests", () => {
  it("downloads a missing file from the pinned commit into the cache", async () => {
    const cache = join(temporaryDirectory(), "cache");
    const files = { "a.aff": "SET UTF-8\n" };
    const { urls, download } = serving(files);

    await downloadHunspellTests(listOf(files), cache, { download });

    expect(readFileSync(join(cache, "a.aff"), "utf8")).toBe("SET UTF-8\n");
    expect(urls).toEqual([
      "https://raw.githubusercontent.com/hunspell/hunspell/c0ffee/tests/a.aff",
    ]);
  });

  it("downloads nothing when the cached files match their sums", async () => {
    const cache = temporaryDirectory();
    const files = { "a.aff": "SET UTF-8\n" };
    writeTree(cache, files);
    const { urls, download } = serving(files);

    await downloadHunspellTests(listOf(files), cache, { download });

    expect(urls).toEqual([]);
  });

  it("downloads a changed cached file again", async () => {
    const cache = temporaryDirectory();
    writeTree(cache, { "a.aff": "changed" });
    const files = { "a.aff": "SET UTF-8\n" };
    const { download } = serving(files);

    await downloadHunspellTests(listOf(files), cache, { download });

    expect(readFileSync(join(cache, "a.aff"), "utf8")).toBe("SET UTF-8\n");
  });

  it("fails on a download with another sum and does not cache it", async () => {
    const { cache, download, run } = downloadOne([
      () => new Response("tampered"),
    ]);

    await expect(run).rejects.toThrow(
      "a.aff: the download has another SHA-256",
    );
    expect(readdirSync(cache)).toEqual([]);
    expect(download).toHaveBeenCalledTimes(1);
  });

  it.each([400, 403, 404, 408, 499])(
    "fails at once on status %i, naming the file and the status",
    async (status) => {
      const { download, run } = downloadOne([failing(status)]);

      await expect(run).rejects.toThrow(`a.aff: HTTP status ${status}`);
      expect(download).toHaveBeenCalledTimes(1);
    },
  );

  it("removes the files that the list does not name", async () => {
    const cache = temporaryDirectory();
    const files = { "a.aff": "SET UTF-8\n" };
    writeTree(cache, { ...files, "old.dic": "1\nold\n", "old/a.aff": "" });
    const { download } = serving(files);

    await downloadHunspellTests(listOf(files), cache, { download });

    expect(readdirSync(cache)).toEqual(["a.aff"]);
  });

  it("replaces a cached file by renaming, never writing into it", async () => {
    const cache = temporaryDirectory();
    writeTree(cache, { "a.aff": "changed" });
    // A second name of the old file shows whether its bytes were overwritten.
    const old = join(temporaryDirectory(), "old");
    linkSync(join(cache, "a.aff"), old);
    const files = { "a.aff": "SET UTF-8\n" };
    const { download } = serving(files);

    await downloadHunspellTests(listOf(files), cache, { download });

    expect(readFileSync(old, "utf8")).toBe("changed");
    expect(readdirSync(cache)).toEqual(["a.aff"]);
  });

  it("downloads a file again, after a pause, when the server answers 503", async () => {
    const { cache, pause, run } = downloadOne([failing(503), good]);

    await run;

    expect(cachedText(cache)).toBe(TEXT);
    expect(pause.mock.calls).toEqual([[1000]]);
  });

  it.each([429, 500, 599])(
    "downloads again after status %i",
    async (status) => {
      const { cache, run } = downloadOne([failing(status), good]);

      await run;

      expect(cachedText(cache)).toBe(TEXT);
    },
  );

  it.each(["ECONNRESET", "ENOTFOUND", "UND_ERR_CONNECT_TIMEOUT"])(
    "downloads again after the connection is lost with %s",
    async (code) => {
      const { cache, pause, run } = downloadOne([
        () => {
          throw fetchError(code, "lost");
        },
        good,
      ]);

      await run;

      expect(cachedText(cache)).toBe(TEXT);
      expect(pause.mock.calls).toEqual([[1000]]);
    },
  );

  it("downloads again after the connection is lost within the file", async () => {
    const cutOff = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("SET"));
        controller.error(fetchError("UND_ERR_SOCKET", "other side closed"));
      },
    });
    const { cache, pause, run } = downloadOne([
      () => new Response(cutOff),
      good,
    ]);

    await run;

    expect(cachedText(cache)).toBe(TEXT);
    expect(pause.mock.calls).toEqual([[1000]]);
  });

  it("fails after the last try, naming the file and the last status", async () => {
    const { cache, download, pause, run } = downloadOne([failing(503)]);

    await expect(run).rejects.toThrow("a.aff: HTTP status 503 (tries: 5)");
    expect(download).toHaveBeenCalledTimes(5);
    expect(pause.mock.calls).toEqual([[1000], [2000], [4000], [8000]]);
    expect(readdirSync(cache)).toEqual([]);
  });

  it("tries once more than it is given pauses", async () => {
    const { pause, run } = downloadOne([failing(503)], { pausesMs: [30] });

    await expect(run).rejects.toThrow("a.aff: HTTP status 503 (tries: 2)");
    expect(pause.mock.calls).toEqual([[30]]);
  });

  it("fails after the last try, naming the file and the last error", async () => {
    const lost = fetchError("ECONNRESET", "read ECONNRESET");
    const { run } = downloadOne([
      failing(503),
      () => {
        throw lost;
      },
    ]);

    await expect(run).rejects.toMatchObject({
      message: "a.aff: read ECONNRESET (tries: 5)",
      cause: lost,
    });
  });

  it("fails at once on an error that another try cannot mend", async () => {
    const refused = fetchError(
      "DEPTH_ZERO_SELF_SIGNED_CERT",
      "self-signed certificate",
    );
    const { download, run } = downloadOne([
      () => {
        throw refused;
      },
    ]);

    await expect(run).rejects.toMatchObject({
      message: "a.aff: self-signed certificate",
      cause: refused,
    });
    expect(download).toHaveBeenCalledTimes(1);
  });

  it("gives up a try that gets no answer in time, and tries again", async () => {
    const download = vi.fn(
      (_url: string, signal: AbortSignal) =>
        new Promise<Response>((_resolve, reject) => {
          signal.addEventListener("abort", () => {
            reject(signal.reason as Error);
          });
        }),
    );
    const { run } = downloadOne([], { download, pausesMs: [30], timeoutMs: 1 });

    await expect(run).rejects.toThrow(/^a\.aff: .*timeout \(tries: 2\)$/);
    expect(download).toHaveBeenCalledTimes(2);
  });
});
