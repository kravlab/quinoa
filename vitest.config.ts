// One Vitest configuration for every test level except end-to-end (QA-4).
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// Branded Chrome by default, as in CI; a developer without it can set
// QUINOA_BROWSER_CHANNEL=chromium to use the bundled browser (QA-5).
const channel = process.env["QUINOA_BROWSER_CHANNEL"] || "chrome";

/**
 * Browser Mode settings of a project that needs real Web APIs. A new object for
 * each project: Vitest writes the project's name into its browser instance.
 */
function browser() {
  return {
    enabled: true,
    headless: true,
    provider: playwright({ launchOptions: { channel } }),
    instances: [{ browser: "chromium" as const }],
  };
}

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "core",
          environment: "node",
          include: ["src/core/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "platform",
          include: ["src/platform/**/*.test.ts"],
          browser: browser(),
        },
      },
      {
        plugins: [svelte()],
        test: {
          name: "ui",
          include: ["src/ui/**/*.test.ts"],
          browser: browser(),
        },
      },
      {
        test: {
          name: "tooling",
          environment: "node",
          include: ["tests/tooling/**/*.test.ts"],
          // Each case starts a linter, a dependency scan or a type check,
          // which takes longer than the default limit on a loaded machine.
          testTimeout: 30_000,
        },
      },
    ],
    coverage: {
      provider: "v8",
      // UI and tooling are not measured (QA-9).
      include: ["src/core/**/*.ts", "src/platform/**/*.ts"],
      exclude: ["**/*.test.ts", "**/*.contract.ts", "**/*.d.ts"],
      // A glob threshold only: platform is reported but never fails the run.
      thresholds: {
        "src/core/**": { functions: 100, branches: 90 },
      },
    },
  },
});
