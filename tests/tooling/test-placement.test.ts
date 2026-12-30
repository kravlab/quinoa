// A test file in the wrong folder of src would pass the gate without a word: no
// Vitest project runs it, or no TypeScript project checks it.
import { readdirSync } from "node:fs";
import { join } from "node:path";

import { expect, it } from "vitest";

import { root } from "./fixture-tree.ts";

/** The files under `folder`, a path of the repository, that match `pattern`. */
function filesIn(folder: string, pattern: RegExp): string[] {
  return readdirSync(join(root, folder), { recursive: true, encoding: "utf8" })
    .filter((path) => pattern.test(path))
    .map((path) => join(folder, path));
}

it("finds no test in src/app, which would never run", () => {
  expect(
    filesIn("src/app", /\.test\.ts$/),
    "No Vitest project includes src/app. Move the logic under test to " +
      "src/core, src/platform or src/ui and test it there, or test the " +
      "started app in e2e/.",
  ).toEqual([]);
});

it("finds no test in src/platform/worker, which would never be typed", () => {
  expect(
    filesIn("src/platform/worker", /\.(test|contract)\.ts$/),
    "tsconfig.worker.json leaves tests and contract suites out, and " +
      "tsconfig.app.json the whole folder. Put them in src/platform/ itself: " +
      "they run in the page, not in a Worker.",
  ).toEqual([]);
});
