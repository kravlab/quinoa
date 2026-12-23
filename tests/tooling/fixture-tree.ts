// Runs a real tool of the gate over a throwaway source tree, so that a rule is
// proven by the violation it has to catch. The tree lives outside the
// repository, so fixtures never reach the real gate.
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

/** The repository root, where the configs under test live. */
export const root = resolve(import.meta.dirname, "../..");

/** The outcome of one run: whether the gate would fail, and what it printed. */
export interface ToolRun {
  failed: boolean;
  output: string;
}

/**
 * Writes `files` (path to content) under `root`, creating their directories.
 * Shared by every fixture, so that each lays out its tree the same way.
 */
export function writeTree(root: string, files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
}

/**
 * Writes `files` (path to source) into a temporary directory and runs the Node
 * CLI `bin`, a path inside node_modules, with that directory as its root.
 */
export function runInFixtureTree(
  files: Record<string, string>,
  bin: string,
  args: string[],
): ToolRun {
  const tree = mkdtempSync(join(tmpdir(), "quinoa-fixture-"));
  try {
    // Package imports must resolve as they do in the real tree.
    symlinkSync(join(root, "node_modules"), join(tree, "node_modules"));
    writeTree(tree, files);
    const run = spawnSync(
      process.execPath,
      [join(root, "node_modules", bin), ...args],
      {
        cwd: tree,
        encoding: "utf8",
      },
    );
    // A crash also exits non-zero; surface it instead of an empty finding list.
    if (run.error !== undefined || run.stderr !== "") {
      throw run.error ?? new Error(run.stderr);
    }
    return { failed: run.status !== 0, output: run.stdout };
  } finally {
    rmSync(tree, { recursive: true, force: true });
  }
}
