// A real TypeScript project of the repository, run over a fixture tree.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { root, runInFixtureTree } from "./fixture-tree.ts";

/** The outcome of one type check: whether the gate would fail, and why. */
export interface TypeCheckResult {
  failed: boolean;
  errors: string[];
}

/**
 * Type-checks `sources` with the project file `project`. `real` names the
 * repository files the project is made of, copied into the tree unchanged.
 */
export function checkFixture(
  project: string,
  real: string[],
  sources: Record<string, string>,
): TypeCheckResult {
  const files = Object.fromEntries(
    [project, ...real].map((path) => [
      path,
      readFileSync(join(root, path), "utf8"),
    ]),
  );
  const { failed, output } = runInFixtureTree(
    { ...files, ...sources },
    "typescript/bin/tsc",
    ["--project", project],
  );
  return {
    failed,
    errors: [...output.matchAll(/error TS\d+: (.*)$/gm)].flatMap((match) =>
      match.slice(1),
    ),
  };
}
