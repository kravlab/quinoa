// The build version that About shows and the console logs (BUILD-23).
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { build, loadConfigFromFile } from "vite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildVersion } from "../../scripts/build-version.ts";
import { root } from "./fixture-tree.ts";
import { createViteFixture, viteConfig } from "./vite-fixture.ts";

/** An invented hash, so that the expected value does not come from git. */
const HASH = "0123456789abcdef0123456789abcdef01234567";

let directory: string;

beforeEach(() => {
  // A git hook that runs the tests would point every git call at its own
  // repository, and `git init` would then write there.
  for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR"]) {
    vi.stubEnv(name, undefined);
  }
  directory = mkdtempSync(join(tmpdir(), "quinoa-git-"));
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});

describe("buildVersion", () => {
  it("gives the full commit hash of HEAD", () => {
    execFileSync("git", ["init", "--quiet"], { cwd: directory });
    // A detached HEAD names its commit, which git does not have to hold.
    writeFileSync(join(directory, ".git/HEAD"), `${HASH}\n`);

    expect(buildVersion(directory)).toBe(HASH);
  });

  it("says why it stops outside a git repository", () => {
    expect(() => buildVersion(directory)).toThrow(
      "The build version is the commit hash of HEAD, which `git rev-parse HEAD` could not give. Build inside a git repository that has a commit.",
    );
  });
});

describe("the production build", () => {
  it("puts the hash of HEAD into the code of the app", async () => {
    const real = await loadConfigFromFile(
      { command: "build", mode: "production" },
      join(root, "vite.config.ts"),
    );
    const fixture = createViteFixture({
      "index.html":
        '<!doctype html><script type="module" src="/main.js"></script>\n',
      "main.js": "console.info(import.meta.env.QUINOA_BUILD_VERSION);\n",
    });
    try {
      await build({
        ...viteConfig(fixture.root, []),
        define: real?.config.define ?? {},
      });
      const assets = join(fixture.root, "dist/assets");
      const [script = ""] = readdirSync(assets);
      const head = execFileSync("git", ["rev-parse", "HEAD"], {
        cwd: root,
        encoding: "utf8",
      }).trim();

      expect(readFileSync(join(assets, script), "utf8")).toContain(head);
    } finally {
      fixture.remove();
    }
  });
});
