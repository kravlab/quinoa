// What the tests read from the built app, whose file names carry hashes.
import { readdirSync, readFileSync } from "node:fs";

import type { UiKind } from "../../src/core/ui-choice.ts";

const dist = new URL("../../dist/", import.meta.url);

/** The path of a file of the build, for tests that look into it. */
export function buildFile(path: string): URL {
  return new URL(path, dist);
}

/** The URL path of the one script of the build that holds `text`. */
function scriptHolding(text: string): string {
  const found = readdirSync(buildFile("assets/")).filter(
    (name) =>
      name.endsWith(".js") &&
      readFileSync(buildFile(`assets/${name}`), "utf8").includes(text),
  );
  if (found.length !== 1) {
    throw new Error(`${found.length} scripts of the build hold ${text}`);
  }
  return `/assets/${found[0]}`;
}

/** The script of the Worker that looks for createSyncAccessHandle. */
export function probeWorkerScript(): string {
  return scriptHolding("createSyncAccessHandle");
}

/** The chunk of one UI, found by the markup only that UI renders. */
export function uiChunk(ui: UiKind): string {
  return scriptHolding(`data-ui="${ui}"`);
}
