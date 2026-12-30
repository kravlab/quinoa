// The service worker and manifest plugin through the real Vite build of a
// throwaway project (BUILD-7 to BUILD-10, BUILD-17, BUILD-18).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { headersPlugin } from "../../scripts/vite-headers-plugin.ts";
import { pwaPlugin } from "../../scripts/vite-pwa.ts";
import { runServiceWorker } from "./service-worker.ts";
import {
  createViteFixture,
  viteConfig,
  type ViteFixture,
} from "./vite-fixture.ts";

/** A small app with a file of every type that the precache has to hold. */
const PROJECT: Record<string, string> = {
  "headers.json": '[{ "path": "/*", "headers": { "X-Rule": "1" } }]',
  "index.html":
    '<!doctype html><html><head><link rel="stylesheet" href="/style.css"><script type="module" src="/main.js"></script></head></html>\n',
  "style.css": "body { color: white; }\n",
  "main.js":
    "new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });\n",
  "worker.js": "self.onmessage = () => {};\n",
  "public/probe.wasm": "\0asm\x01\0\0\0",
  "public/font.woff2": "wOF2",
  "public/icon.svg": '<svg xmlns="http://www.w3.org/2000/svg"/>\n',
  "public/icons/probe.png": "PNG",
  // The plugin takes defaults of the manifest from it, which none may reach.
  "package.json": '{ "name": "probe-package", "description": "Not for users" }',
};

/** Builds the project at `root` with the header file and the plugin. */
async function buildProject(root: string): Promise<void> {
  const from = process.cwd();
  // The plugin reads package.json of the working directory, as in a real run.
  process.chdir(root);
  try {
    await build(
      viteConfig(root, [headersPlugin(), pwaPlugin({ name: "Probe" })]),
    );
  } finally {
    process.chdir(from);
  }
}

/** Every file of the built directory, as a path relative to it. */
function filesOf(dist: string): string[] {
  return readdirSync(dist, { recursive: true, encoding: "utf8" })
    .filter((path) => statSync(join(dist, path)).isFile())
    .sort();
}

/** The URL of every entry of the precache list, repeats included. */
function precachedUrls(worker: string): string[] {
  return [...worker.matchAll(/\burl"?:\s*"([^"]*)",\s*"?revision/g)]
    .map(([, url = ""]) => url)
    .sort();
}

let fixture: ViteFixture;
let worker: string;

beforeAll(async () => {
  fixture = createViteFixture(PROJECT);
  await buildProject(fixture.root);
  worker = readFileSync(join(fixture.root, "dist/sw.js"), "utf8");
});

afterAll(() => {
  fixture.remove();
});

describe("a complete build", () => {
  it("precaches every file it writes, each once", () => {
    // The two files the app never loads (BUILD-9).
    const loaded = filesOf(join(fixture.root, "dist")).filter(
      (file) => file !== "sw.js" && file !== "_headers",
    );

    expect(precachedUrls(worker)).toEqual(loaded);
    expect(loaded).toEqual(
      expect.arrayContaining([
        "font.woff2",
        "icon.svg",
        "icons/probe.png",
        "index.html",
        "manifest.webmanifest",
        "probe.wasm",
        expect.stringMatching(/^assets\/.+\.css$/),
        expect.stringMatching(/^assets\/worker-.+\.js$/),
      ]),
    );
  });
});

describe("the manifest", () => {
  it("holds the fields of the specification and no other", () => {
    const written = readFileSync(
      join(fixture.root, "dist/manifest.webmanifest"),
      "utf8",
    );

    expect(JSON.parse(written)).toEqual({
      id: "/",
      start_url: "/",
      scope: "/",
      name: "Probe",
      short_name: "Probe",
      display: "standalone",
      theme_color: "#000000",
      background_color: "#000000",
      icons: [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
        {
          src: "/icons/icon-maskable-512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ],
    });
  });

  it("is linked from the page", () => {
    const page = readFileSync(join(fixture.root, "dist/index.html"), "utf8");

    expect(page).toContain(
      '<link rel="manifest" href="/manifest.webmanifest">',
    );
  });
});

describe("the service worker", () => {
  // Vitest runs with NODE_ENV=test, which the plugin would otherwise follow.
  it("is the production build of Workbox, whatever NODE_ENV says", () => {
    expect(worker).not.toContain("Router is responding to");
  });

  it.each(["/", "/index.html", "/probe.wasm"])(
    "answers %s from the precache",
    (url) => {
      expect(runServiceWorker(worker).answers(url)).toBe(true);
    },
  );

  // A runtime route would answer some of these (BUILD-8), and a navigation
  // fallback would turn a missing page into the app.
  it.each([
    ["/gone.wasm", "no-cors"],
    ["/api/words", "cors"],
    ["https://other.example.com/script.js", "no-cors"],
    ["/gone", "navigate"],
  ])("leaves %s to the network", (url, mode) => {
    expect(runServiceWorker(worker).answers(url, mode)).toBe(false);
  });

  // With registerType "prompt" the page decides when to update (BUILD-10).
  it("waits for the page before it takes over", () => {
    const running = runServiceWorker(worker);

    running.activate();
    expect([running.skips(), running.claims()]).toEqual([0, 0]);

    running.post({ type: "SKIP_WAITING" });
    expect([running.skips(), running.claims()]).toEqual([1, 0]);
  });
});

describe("a file that the precache leaves out", () => {
  /** Builds the small app with `files` added to it. */
  async function buildWith(files: Record<string, string>): Promise<void> {
    const other = createViteFixture({ ...PROJECT, ...files });
    try {
      await buildProject(other.root);
    } finally {
      other.remove();
    }
  }

  it("fails the build and is named when no pattern covers it", async () => {
    await expect(
      buildWith({ "public/data/words.json": "{}", "public/.hidden": "" }),
    ).rejects.toThrow(
      "left out of the precache (BUILD-9): .hidden, data/words.json",
    );
  });

  // Workbox takes files of up to 2 MiB and would only warn about this one.
  it("fails the build and is named when it is over the size limit", async () => {
    await expect(
      buildWith({ "public/large.wasm": "\0".repeat(2 * 1024 * 1024 + 1) }),
    ).rejects.toThrow("left out of the precache (BUILD-9): large.wasm");
  });
});
