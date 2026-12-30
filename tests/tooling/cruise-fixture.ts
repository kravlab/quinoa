// The real dependency-cruiser config, run over a fixture tree.
import { join } from "node:path";

import { root, runInFixtureTree } from "./fixture-tree.ts";

/** The outcome of one run: whether the gate would fail, and why. */
export interface CruiseResult {
  failed: boolean;
  rules: string[];
}

/** Cruises the top-level directories of `files` and names the broken rules. */
export function cruiseFixture(files: Record<string, string>): CruiseResult {
  const tops = new Set(
    Object.keys(files).map((path) => path.slice(0, path.indexOf("/"))),
  );
  const { failed, output } = runInFixtureTree(
    files,
    "dependency-cruiser/bin/dependency-cruiser.mjs",
    ["--config", join(root, ".dependency-cruiser.js"), ...tops],
  );
  return {
    failed,
    rules: [...output.matchAll(/^\s*error ([\w-]+):/gm)].flatMap((match) =>
      match.slice(1),
    ),
  };
}
