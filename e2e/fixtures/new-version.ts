// Build B of the tests of the update: the app of this source as a new version that
// also raises the version of the database (QA-12). Build A is the ordinary one.
import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { build } from "vite";

import { emptyMigrationPlugin } from "../../scripts/vite-empty-migration-plugin.ts";

/** The build version of B, which About shows; that of A is a commit. */
export const NEW_VERSION = "build-b-of-the-update-tests";

/**
 * Where B is. Playwright empties the directory around it when a run starts, so no
 * test can meet the B of an earlier run.
 */
const directory = resolve("test-results/build-b");

/** Builds B by the settings of the ordinary build. */
export async function buildNewVersion(): Promise<void> {
  // Playwright has set it to "test", which Vite would take for no production.
  process.env["NODE_ENV"] = "production";
  await build({
    logLevel: "warn",
    plugins: [emptyMigrationPlugin()],
    define: {
      "import.meta.env.QUINOA_BUILD_VERSION": JSON.stringify(NEW_VERSION),
    },
    build: {
      outDir: directory,
      // The UI is the same in both, and so would be the names of its files: no file
      // of A would be gone.
      rolldownOptions: {
        output: { chunkFileNames: "assets/b-[name]-[hash].js" },
      },
    },
  });
}

/** The directory of B. Throws when this run has not built it. */
export function newVersionDirectory(): string {
  if (!existsSync(directory)) {
    throw new Error("Build B is missing: run the project that builds it too.");
  }
  return directory;
}
