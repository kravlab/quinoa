// What the tests read from the built app, whose file names carry hashes.
import { readdirSync, readFileSync } from "node:fs";

import type { UiKind } from "../../src/core/ui-choice.ts";

const dist = new URL("../../dist/", import.meta.url);

/** The path of a file of the build, for tests that look into it. */
export function buildFile(path: string): URL {
  return new URL(path, dist);
}

/**
 * The URL path of the one script of the build whose name `matches`. Throws when
 * there is none or more than one; `description` ends the message of that.
 */
function onlyScript(
  matches: (name: string) => boolean,
  description: string,
): string {
  const found = readdirSync(buildFile("assets/")).filter(matches);
  if (found.length !== 1) {
    throw new Error(`${found.length} scripts of the build ${description}`);
  }
  return `/assets/${found[0]}`;
}

/** The URL path of the one script of the build that holds `text`. */
function scriptHolding(text: string): string {
  return onlyScript(
    (name) =>
      name.endsWith(".js") &&
      readFileSync(buildFile(`assets/${name}`), "utf8").includes(text),
    `hold ${text}`,
  );
}

/**
 * The script of the Worker that looks for createSyncAccessHandle. Found by its
 * name, as the scripts of the dictionary store hold that text too.
 */
export function probeWorkerScript(): string {
  return onlyScript(
    (name) => /^sync-access-probe-.*\.js$/.test(name),
    "are the probe",
  );
}

/** The script that index.html starts the app with. */
export function entryScript(): string {
  return onlyScript(
    (name) => /^index-.*\.js$/.test(name),
    "are the entry script",
  );
}

/** The chunk of one UI, found by the markup only that UI renders. */
export function uiChunk(ui: UiKind): string {
  return scriptHolding(`data-ui="${ui}"`);
}
