// Builds a throwaway project with the header and the service worker plugins, and
// reads what came out, for the tests of the service worker.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { build } from "vite";

import { headersPlugin } from "../../scripts/vite-headers-plugin.ts";
import { pwaPlugin, type PwaPluginOptions } from "../../scripts/vite-pwa.ts";
import { viteConfig } from "./vite-fixture.ts";

/** Builds the project at `root` with the header file and the plugin. */
export async function buildPwa(
  root: string,
  options: PwaPluginOptions,
): Promise<void> {
  const from = process.cwd();
  // The plugin reads package.json of the working directory, as in a real run.
  process.chdir(root);
  try {
    await build(viteConfig(root, [headersPlugin(), pwaPlugin(options)]));
  } finally {
    process.chdir(from);
  }
}

/** Every file of the built directory, as a path relative to it. */
export function filesOf(dist: string): string[] {
  return readdirSync(dist, { recursive: true, encoding: "utf8" })
    .filter((path) => statSync(join(dist, path)).isFile())
    .sort();
}

/** The URL of every entry of the precache list, repeats included. */
export function precachedUrls(worker: string): string[] {
  return [...worker.matchAll(/\burl"?:\s*"([^"]*)",\s*"?revision/g)]
    .map(([, url = ""]) => url)
    .sort();
}
