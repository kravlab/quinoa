// The setup of a cloud session, which gives it the Node of .node-version and the
// WebKit of the project's Playwright.
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { root, writeTree } from "./fixture-tree.ts";

/** A version that the stand-in of nvm cannot install. */
const MISSING = "98.0.404";

/**
 * Stands in for nvm, which downloads Node: `nvm install -b <version>` makes a
 * `node` that only tells its version. A failure gives a status and no NVM_BIN,
 * like that of nvm.
 */
const NVM = `
nvm() {
  [ "$1 $2" = "install -b" ] || return 1
  [ "$3" != "${MISSING}" ] || return 3
  NVM_BIN=$NVM_DIR/versions/node/v$3/bin
  mkdir -p "$NVM_BIN"
  printf '#!/bin/sh\\necho v%s\\n' "$3" >"$NVM_BIN/node"
  chmod +x "$NVM_BIN/node"
}
`;

/**
 * Stands in for pnpm and for the Playwright that it installs. The lock file of
 * the checkout holds nothing but the version of Playwright, and WebKit gets the
 * same version. Like the real one, this Playwright removes the browsers that it
 * does not know, unless told not to.
 */
const PNPM = `#!/bin/sh
set -e
case "$*" in
"install --frozen-lockfile")
  mkdir -p node_modules
  cp pnpm-lock.yaml node_modules/playwright
  ;;
"exec playwright install --with-deps webkit")
  [ -n "$PLAYWRIGHT_SKIP_BROWSER_GC" ] || rm -rf "$PLAYWRIGHT_BROWSERS_PATH"/*
  mkdir -p "$PLAYWRIGHT_BROWSERS_PATH/webkit-$(cat node_modules/playwright)"
  ;;
*) exit 1 ;;
esac
`;

let directory: string;
let checkout: string;
let home: string;
let browsers: string;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "quinoa-env-setup-"));
  checkout = join(directory, "checkout");
  home = join(directory, "home");
  browsers = join(directory, "browsers");
  for (const path of [home, browsers]) mkdirSync(path);
  writeTree(directory, {
    "nvm/nvm.sh": NVM,
    "bin/pnpm": PNPM,
    "checkout/pnpm-lock.yaml": "1.2.3",
  });
  chmodSync(join(directory, "bin/pnpm"), 0o755);
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

/** Runs the script for the checkout, as the setup of the environment does. */
function setUp() {
  return spawnSync(
    "bash",
    [join(root, "scripts/claude_env_setup.sh"), checkout],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: home,
        NVM_DIR: join(directory, "nvm"),
        PATH: `${join(directory, "bin")}:${process.env.PATH ?? ""}`,
        PLAYWRIGHT_BROWSERS_PATH: browsers,
        // Only the script may set it: from outside, it would hide that the
        // script no longer does.
        PLAYWRIGHT_SKIP_BROWSER_GC: "",
      },
    },
  );
}

/** Names the version that the checkout asks for. */
function pin(version: string): void {
  writeFileSync(join(checkout, ".node-version"), `${version}\n`);
}

/** The version of the `node` that a session finds first. */
function sessionNode(): string {
  return execFileSync(join(home, ".local/bin/node"), ["--version"], {
    encoding: "utf8",
  }).trim();
}

describe("the setup of a cloud session", () => {
  it("gives the session the Node version of .node-version", () => {
    pin("98.7.6");

    expect(setUp()).toMatchObject({ status: 0, stderr: "" });
    expect(sessionNode()).toBe("v98.7.6");
  });

  it("follows .node-version when it names another version", () => {
    pin("98.7.6");
    setUp();
    pin("98.8.0");

    expect(setUp()).toMatchObject({ status: 0, stderr: "" });
    expect(sessionNode()).toBe("v98.8.0");
  });

  it("fails and leaves the session its Node when the install fails", () => {
    pin("98.7.6");
    setUp();
    pin(MISSING);

    expect(setUp().status).not.toBe(0);
    expect(sessionNode()).toBe("v98.7.6");
  });

  it("fails when the checkout has no .node-version", () => {
    const { status, stderr } = setUp();

    expect(status).not.toBe(0);
    expect(stderr).toContain(".node-version: No such file or directory");
    expect(existsSync(join(home, ".local/bin/node"))).toBe(false);
  });

  it("gives the session the WebKit of the project's Playwright", () => {
    pin("98.7.6");

    expect(setUp()).toMatchObject({ status: 0, stderr: "" });
    expect(readdirSync(browsers)).toEqual(["webkit-1.2.3"]);
  });

  it("keeps the browsers of the image", () => {
    pin("98.7.6");
    mkdirSync(join(browsers, "chromium-1"));

    expect(setUp()).toMatchObject({ status: 0, stderr: "" });
    expect(readdirSync(browsers)).toContain("chromium-1");
  });

  it("fails and still gives the session its Node when WebKit cannot come", () => {
    pin("98.7.6");
    rmSync(join(checkout, "pnpm-lock.yaml"));

    expect(setUp().status).not.toBe(0);
    expect(sessionNode()).toBe("v98.7.6");
  });
});
