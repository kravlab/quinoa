// The header plugin through the real Vite build and preview server, which is the
// end-to-end test server (QA-10).
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { build, preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { headersPlugin } from "../../scripts/vite-headers-plugin.ts";
import { root } from "./fixture-tree.ts";
import {
  createViteFixture,
  viteConfig,
  type ViteFixture,
} from "./vite-fixture.ts";

/** The policy of BUILD-4, as the specification words it. */
const CSP =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; media-src 'self' blob:";

let fixture: ViteFixture;
let server: PreviewServer;

/** Builds the project at `root` and serves it as the end-to-end server does. */
async function buildAndPreview(root: string): Promise<PreviewServer> {
  await build(viteConfig(root, [headersPlugin()]));
  return preview({
    ...viteConfig(root, [headersPlugin()]),
    // Any free port: tests must not collide with a running server.
    preview: { port: 0 },
  });
}

/** Asks a preview server for `path`. */
function get(path: string, method = "GET", from = server): Promise<Response> {
  return fetch(new URL(path, from.resolvedUrls?.local[0]), { method });
}

beforeAll(async () => {
  fixture = createViteFixture({
    // The real rules, so that the spec's values are what gets served.
    "headers.json": readFileSync(join(root, "headers.json"), "utf8"),
    "index.html":
      '<!doctype html><script type="module" src="/main.js"></script>\n',
    "main.js": "new Worker('/worker.js');\n",
    "public/worker.js": "self.onmessage = () => {};\n",
    "public/probe.wasm": "\0asm\x01\0\0\0",
    "public/probe.mjs": "export default 1;\n",
    // Stand-ins: only the paths that the rules name matter here.
    "public/sw.js": "self.onmessage = () => {};\n",
    "public/manifest.webmanifest": "{}\n",
  });
  server = await buildAndPreview(fixture.root);
});

afterAll(async () => {
  await server.close();
  fixture.remove();
});

describe("the build", () => {
  it("stops on a malformed rule and names it", async () => {
    const broken = createViteFixture({
      "headers.json": '[{ "path": "gone", "headers": { "A": "1" } }]',
      "index.html": "<!doctype html>\n",
    });
    try {
      await expect(
        build(viteConfig(broken.root, [headersPlugin()])),
      ).rejects.toThrow(/headers\.json: rule 1: "path" must start with "\/"/);
    } finally {
      broken.remove();
    }
  });

  it("reads the rules from another directory when it is given one", async () => {
    const page = createViteFixture({
      "headers.json": '[{ "path": "/*", "headers": { "A": "1" } }]',
      "page/index.html": "<!doctype html>\n",
    });
    try {
      const plugin = headersPlugin({ rulesIn: page.root });
      await build(viteConfig(join(page.root, "page"), [plugin]));

      const written = join(page.root, "page/dist/_headers");
      expect(readFileSync(written, "utf8")).toBe("/*\n  A: 1\n");
    } finally {
      page.remove();
    }
  });

  it("writes the rules as _headers next to the app", () => {
    const written = readFileSync(join(fixture.root, "dist/_headers"), "utf8");

    expect(written).toBe(
      `/*
  Content-Security-Policy: ${CSP}

/
  Cache-Control: no-cache

/index.html
  Cache-Control: no-cache

/sw.js
  Cache-Control: no-cache

/manifest.webmanifest
  Cache-Control: no-cache

/*.wasm
  Content-Type: application/wasm

/*.mjs
  Content-Type: text/javascript
`,
    );
  });
});

describe("the preview server", () => {
  it.each(["/", "/index.html", "/index.html?v=1", "/worker.js", "/sw.js"])(
    "sends the CSP with %s",
    async (path) => {
      const response = await get(path);

      expect(response.status).toBe(200);
      expect(response.headers.get("content-security-policy")).toBe(CSP);
    },
  );

  it.each(["/", "/index.html", "/sw.js", "/manifest.webmanifest"])(
    "sends no-cache with %s",
    async (path) => {
      const response = await get(path);

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-cache");
    },
  );

  // Vite answers HEAD along another path than a GET it can compress.
  it.each([
    ["GET", "/worker.js"],
    ["HEAD", "/worker.js"],
    ["GET", "/probe.wasm"],
  ])("sends no cache policy to %s %s", async (method, path) => {
    const response = await get(path, method);

    expect(response.headers.get("cache-control")).toBeNull();
  });

  // A module script sends Origin; Vite would answer with a CORS grant of its own.
  it("adds no CORS grant, which no rule gives", async () => {
    const own = new URL(server.resolvedUrls?.local[0] ?? "").origin;
    const response = await fetch(new URL("/worker.js", own), {
      headers: { origin: own },
    });

    expect(response.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("sends application/wasm with a .wasm file", async () => {
    const response = await get("/probe.wasm");

    expect(response.headers.get("content-type")).toBe("application/wasm");
  });

  it("sends a JavaScript type with a .mjs file", async () => {
    const response = await get("/probe.mjs");

    expect(response.headers.get("content-type")).toBe("text/javascript");
  });

  it.each(["/assets/gone.js", "/gone.wasm", "/gone", "/gone.html"])(
    "answers 404 for %s, never the app's page",
    async (path) => {
      const response = await get(path);

      expect(response.status).toBe(404);
      expect(await response.text()).toBe("");
    },
  );
});

describe("a rule that disagrees with a header of Vite", () => {
  let other: ViteFixture;
  let otherServer: PreviewServer;

  beforeAll(async () => {
    other = createViteFixture({
      "headers.json": JSON.stringify([
        { path: "/", headers: { "Cache-Control": "no-store" } },
        {
          path: "/worker.js",
          headers: {
            "cache-control": "max-age=60",
            "Content-Type": "text/plain",
          },
        },
      ]),
      "index.html": "<!doctype html>\n",
      "public/worker.js": "self.onmessage = () => {};\n",
    });
    otherServer = await buildAndPreview(other.root);
  });

  afterAll(async () => {
    await otherServer.close();
    other.remove();
  });

  it.each([
    ["GET", "/", "cache-control", "no-store"],
    ["GET", "/worker.js", "cache-control", "max-age=60"],
    ["HEAD", "/worker.js", "cache-control", "max-age=60"],
    ["GET", "/worker.js", "content-type", "text/plain"],
  ])("wins: %s %s has %s %s", async (method, path, name, value) => {
    const response = await get(path, method, otherServer);

    expect(response.headers.get(name)).toBe(value);
  });
});
