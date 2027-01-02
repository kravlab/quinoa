// The plugin that puts a licence text out of a source archive into the site,
// through the real Vite build and development server.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { build, createServer } from "vite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { licensePlugin } from "../../scripts/vite-license-plugin.ts";
import {
  createViteFixture,
  viteConfig,
  type ViteFixture,
} from "./vite-fixture.ts";

/** The text, with a byte beyond ASCII that must come through as it is. */
const TEXT = "GNU LESSER GENERAL PUBLIC LICENSE\n© the authors\n";

const FILE = {
  archive: "sources/library.tar.xz",
  member: "library-1.0/COPYING",
  fileName: "licenses/LIBRARY.txt",
};

let fixture: ViteFixture;

beforeAll(() => {
  fixture = createViteFixture({
    "index.html": "<!doctype html>\n",
    "library-1.0/COPYING": TEXT,
    "sources/README": "the sources\n",
  });
  execFileSync("tar", ["-cJf", FILE.archive, "library-1.0"], {
    cwd: fixture.root,
  });
});

afterAll(() => {
  fixture.remove();
});

/** Builds the fixture with the plugin, which takes `file`. */
const buildWith = (file = FILE) =>
  build(viteConfig(fixture.root, [licensePlugin(file)]));

describe("the build", () => {
  it("holds the file of the archive under its name", async () => {
    await buildWith();

    const written = join(fixture.root, "dist", FILE.fileName);
    expect(readFileSync(written, "utf8")).toBe(TEXT);
    expect(existsSync(join(fixture.root, "dist/library-1.0"))).toBe(false);
  });

  it("fails and names the file that the archive lacks", async () => {
    await expect(
      buildWith({ ...FILE, member: "library-1.0/GONE" }),
    ).rejects.toThrow(
      /cannot take library-1\.0\/GONE out of .*library\.tar\.xz/,
    );
  });

  it("says which programs it needs when they are not installed", async () => {
    // Where no program is found.
    vi.stubEnv("PATH", fixture.root);
    try {
      await expect(buildWith()).rejects.toThrow(
        "the programs tar and xz must be installed",
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("the development server", () => {
  it("serves the file as plain text", async () => {
    const server = await createServer({
      ...viteConfig(fixture.root, [licensePlugin(FILE)]),
      // Any free port: tests must not collide with a running server.
      server: { port: 0 },
    });
    try {
      await server.listen();
      const url = new URL(FILE.fileName, server.resolvedUrls?.local[0]);

      const response = await fetch(url);

      expect(response.headers.get("content-type")).toBe(
        "text/plain; charset=utf-8",
      );
      expect(await response.text()).toBe(TEXT);
    } finally {
      await server.close();
    }
  });
});
