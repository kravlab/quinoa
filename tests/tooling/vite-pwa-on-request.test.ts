// What the service worker does with the files that the app downloads on request
// and with those that the site only serves (ADR 0005), through the real build.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildPwa, filesOf, precachedUrls } from "./pwa-build.ts";
import { runServiceWorker } from "./service-worker.ts";
import { createViteFixture, type ViteFixture } from "./vite-fixture.ts";

/** A module over the size under which Vite puts a file into the code. */
const MODULE = `/*! licence */\nexport default 1;\n${"// more\n".repeat(600)}`;

/** An app with a folder of files to download, one of which is over 2 MiB. */
const PROJECT: Record<string, string> = {
  "headers.json": '[{ "path": "/*", "headers": { "X-Rule": "1" } }]',
  "index.html":
    '<!doctype html><script type="module" src="/main.js"></script>\n',
  "main.js": [
    "import code from './engine/engine.mjs?url';",
    "import wasm from './engine/engine.wasm.wasm?url';",
    "console.log(code, wasm);",
  ].join("\n"),
  "engine/engine.mjs": MODULE,
  "engine/engine.wasm.wasm": "\0".repeat(2 * 1024 * 1024 + 1),
  // Types may stand beside them, as of the decoder.
  "engine/engine.d.ts": "export {};\n",
  "public/sources/archive.tar.xz": "archive",
  // Of a type that the precache takes everywhere else.
  "public/sources/script.js": "// part of the source\n",
  "public/licences/notice.txt": "Notice\n",
  "package.json": "{}",
};

const CACHE = "probe: engine";

const OPTIONS = {
  name: "Probe",
  onRequest: { directory: "engine", cacheName: CACHE },
  servedOnly: ["sources"],
};

let fixture: ViteFixture;
let dist: string;
let worker: string;
/** The paths that the two files have in the build. */
let downloaded: string[];

beforeAll(async () => {
  fixture = createViteFixture(PROJECT);
  await buildPwa(fixture.root, OPTIONS);
  dist = join(fixture.root, "dist");
  worker = readFileSync(join(dist, "sw.js"), "utf8");
  downloaded = filesOf(dist).filter((file) => /^assets\/engine/.test(file));
});

afterAll(() => {
  fixture.remove();
});

describe("the precache of an app with files to download", () => {
  it("holds every file but those and the folder that is only served", () => {
    const others = filesOf(dist).filter(
      (file) =>
        file !== "sw.js" &&
        file !== "_headers" &&
        !downloaded.includes(file) &&
        !file.startsWith("sources/"),
    );

    expect(downloaded).toHaveLength(2);
    expect(precachedUrls(worker)).toEqual(others);
    expect(others).toContain("licences/notice.txt");
  });

  // A licence header must reach the user as it was written.
  it("leaves the downloaded files as they are", () => {
    const module = downloaded.find((file) => file.endsWith(".mjs"))!;

    expect(readFileSync(join(dist, module), "utf8")).toBe(MODULE);
  });
});

describe("a request for a file to download", () => {
  it("is answered from its cache", async () => {
    const running = runServiceWorker(worker);

    for (const file of downloaded) {
      await expect(running.answerTo(`/${file}`)).resolves.toBe(
        `cache ${CACHE}`,
      );
    }
  });

  // Only the app fills the cache, when the user asks for the download.
  it("goes to the network when it is not there, and stores nothing", async () => {
    const running = runServiceWorker(worker, { empty: [CACHE] });

    for (const file of downloaded) {
      await expect(running.answerTo(`/${file}`)).resolves.toBe("network");
    }
    expect(running.stored()).toEqual([]);
  });

  it.each(["/sources/archive.tar.xz", "/assets/engine-gone.mjs"])(
    "is not what %s is, which is left to the network",
    (url) => {
      expect(runServiceWorker(worker).answers(url)).toBe(false);
    },
  );
});

describe("a build with files to download that goes wrong", () => {
  /** Builds the app with `files` added to it or replaced. */
  async function buildWith(
    files: Record<string, string>,
    options = OPTIONS,
  ): Promise<void> {
    const other = createViteFixture({ ...PROJECT, ...files });
    try {
      await buildPwa(other.root, options);
    } finally {
      other.remove();
    }
  }

  it("fails when another file is left out of the precache", async () => {
    await expect(
      buildWith({
        "public/data/words.json": "{}",
        "public/sources-2/notes.md": "",
      }),
    ).rejects.toThrow(
      "left out of the precache (BUILD-9): data/words.json, sources-2/notes.md",
    );
  });

  // A route for no file would match every request.
  it("fails when the folder holds no file to download", async () => {
    const onRequest = { directory: "empty", cacheName: CACHE };

    await expect(
      buildWith(
        { "empty/types.d.ts": "export {};\n" },
        { ...OPTIONS, onRequest },
      ),
    ).rejects.toThrow("no .mjs or .wasm file to download in empty");
  });

  // The app would then have nothing to download.
  it("fails when a file of the folder is not in the build", async () => {
    await expect(buildWith({ "engine/forgotten.mjs": MODULE })).rejects.toThrow(
      "not emitted by the build: engine/forgotten.mjs",
    );
  });
});
