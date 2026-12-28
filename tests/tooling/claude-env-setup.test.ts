// The setup of a cloud session, which gives it the Node of .node-version.
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { root } from "./fixture-tree.ts";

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

let directory: string;
let checkout: string;
let home: string;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "quinoa-env-setup-"));
  checkout = join(directory, "checkout");
  home = join(directory, "home");
  for (const path of [checkout, home, join(directory, "nvm")]) mkdirSync(path);
  writeFileSync(join(directory, "nvm/nvm.sh"), NVM);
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
      env: { ...process.env, HOME: home, NVM_DIR: join(directory, "nvm") },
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
});
