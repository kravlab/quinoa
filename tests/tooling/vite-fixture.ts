// A throwaway Vite project for one plugin under test, so that the plugin is
// proven through the real build, preview and dev server. It lives outside the
// repository and reads none of its config files.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import type { InlineConfig, PluginOption } from "vite";

/** A temporary project: its root and how to delete it. */
export interface ViteFixture {
  root: string;
  remove: () => void;
}

/** Writes `files` (path to content) into a new temporary directory. */
export function createViteFixture(files: Record<string, string>): ViteFixture {
  const root = mkdtempSync(join(tmpdir(), "quinoa-vite-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return {
    root,
    remove: () => rmSync(root, { recursive: true, force: true }),
  };
}

/** The settings of a quiet run over `root` with only the `plugins` under test. */
export function viteConfig(
  root: string,
  plugins: PluginOption[],
): InlineConfig {
  return { configFile: false, root, logLevel: "silent", plugins };
}
