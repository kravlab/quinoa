// The production build of the benchmark page and its server (QA-19), apart from the
// app: scripts/benchmark-run.ts uses both.
import { join } from "node:path";

import { defineConfig } from "vite";

import { headersPlugin } from "./scripts/vite-headers-plugin.ts";
import { workerSettings } from "./scripts/vite-worker-settings.ts";

export default defineConfig({
  root: join(import.meta.dirname, "benchmarks"),
  // The page gets the headers that the app is served with.
  plugins: [headersPlugin({ rulesIn: import.meta.dirname })],
  build: {
    outDir: "../.benchmarks/site",
    // Outside the root, Vite does not empty it by itself.
    emptyOutDir: true,
  },
  preview: {
    // Neither that of the end-to-end tests nor that of a developer's preview.
    port: 4180,
    strictPort: true,
    // Vite would declare a .gz file of the data as a gzip encoding, which the
    // browser undoes: the page would get other bytes than the file has.
    headers: { "Content-Encoding": "identity" },
  },
  ...workerSettings,
});
