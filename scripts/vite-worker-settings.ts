// The settings that the SQLite Worker needs of Vite, for the build and for the
// tests: Vitest does not read vite.config.ts (QA-13).
import type { UserConfig } from "vite";

/** Spread into the Vite config and into the Vitest project that runs SQLite. */
export const workerSettings = {
  // The page starts its Workers as modules (QA-13).
  worker: { format: "es" },
  // Pre-bundled, SQLite would not find its sqlite3.wasm beside it (QA-13).
  optimizeDeps: { exclude: ["@sqlite.org/sqlite-wasm"] },
} satisfies UserConfig;
