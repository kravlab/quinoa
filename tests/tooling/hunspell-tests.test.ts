// The download of the Hunspell tests/ files (QA-26), run over made-up lists in
// temporary directories with a fake download, so that no test uses the network.
import { createHash } from "node:crypto";
import { linkSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { downloadHunspellTests } from "../../scripts/hunspell-tests.ts";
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

/**
 * A download that serves `files` (name to text) and records every URL it was
 * asked for.
 */
function serving(files: Record<string, string>) {
  const urls: string[] = [];
  const download = (url: string) => {
    urls.push(url);
    return Promise.resolve(new Response(files[url.split("/").at(-1) ?? ""]));
  };
  return { urls, download };
}

describe("downloadHunspellTests", () => {
  it("downloads a missing file from the pinned commit into the cache", async () => {
    const cache = join(temporaryDirectory(), "cache");
    const files = { "a.aff": "SET UTF-8\n" };
    const { urls, download } = serving(files);

    await downloadHunspellTests(listOf(files), cache, download);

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

    await downloadHunspellTests(listOf(files), cache, download);

    expect(urls).toEqual([]);
  });

  it("downloads a changed cached file again", async () => {
    const cache = temporaryDirectory();
    writeTree(cache, { "a.aff": "changed" });
    const files = { "a.aff": "SET UTF-8\n" };
    const { download } = serving(files);

    await downloadHunspellTests(listOf(files), cache, download);

    expect(readFileSync(join(cache, "a.aff"), "utf8")).toBe("SET UTF-8\n");
  });

  it("fails on a download with another sum and does not cache it", async () => {
    const cache = temporaryDirectory();
    const { download } = serving({ "a.aff": "tampered" });

    const run = downloadHunspellTests(
      listOf({ "a.aff": "SET UTF-8\n" }),
      cache,
      download,
    );

    await expect(run).rejects.toThrow(
      "a.aff: the download has another SHA-256",
    );
    expect(readdirSync(cache)).toEqual([]);
  });

  it("fails on a status that is not OK, naming the file and the status", async () => {
    const download = () =>
      Promise.resolve(new Response("404: Not Found", { status: 404 }));

    const run = downloadHunspellTests(
      listOf({ "a.aff": "SET UTF-8\n" }),
      temporaryDirectory(),
      download,
    );

    await expect(run).rejects.toThrow("a.aff: HTTP status 404");
  });

  it("removes the files that the list does not name", async () => {
    const cache = temporaryDirectory();
    const files = { "a.aff": "SET UTF-8\n" };
    writeTree(cache, { ...files, "old.dic": "1\nold\n", "old/a.aff": "" });
    const { download } = serving(files);

    await downloadHunspellTests(listOf(files), cache, download);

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

    await downloadHunspellTests(listOf(files), cache, download);

    expect(readFileSync(old, "utf8")).toBe("changed");
    expect(readdirSync(cache)).toEqual(["a.aff"]);
  });
});
