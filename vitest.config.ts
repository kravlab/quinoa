// One Vitest configuration for every test level except end-to-end (QA-4).
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

import { browserChannel } from "./scripts/browser-channel.ts";
import { workerSettings } from "./scripts/vite-worker-settings.ts";

const channel = browserChannel();

/**
 * Packages the tests of platform import, which Vite prepares before the run:
 * one it only finds during the run makes it reload the running tests.
 */
const platformDependencies = { include: ["chardet"] };

/** The platform tests that hold the pool of the dictionaries. */
const poolTests = "src/platform/**/*.pool.test.ts";

/**
 * The time limit of a test in the projects where the default one is too short on a
 * loaded machine.
 */
const slowTestTimeout = 30_000;

/**
 * Browser Mode settings of a project that needs real Web APIs, in Chrome unless
 * it names WebKit. A new object for each project: Vitest writes the project's
 * name into its browser instance.
 */
function browser(engine: "chromium" | "webkit" = "chromium") {
  return {
    enabled: true,
    headless: true,
    // A channel names a build of Chrome, so WebKit gets none. Its default
    // context has no origin private file system, a persistent one has.
    provider: playwright(
      engine === "chromium"
        ? { launchOptions: { channel } }
        : { persistentContext: true },
    ),
    instances: [{ browser: engine }],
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
          // Some cases only compute, such as the 100,000 forms of DICT-29: a
          // second on an idle machine.
          testTimeout: slowTestTimeout,
        },
      },
      {
        optimizeDeps: platformDependencies,
        test: {
          name: "platform",
          include: ["src/platform/**/*.test.ts"],
          exclude: [poolTests],
          browser: browser(),
        },
      },
      {
        ...workerSettings,
        test: {
          name: "platform-pool",
          include: [poolTests],
          browser: browser(),
          // Test files that hold the pool run one after another (QA-17).
          fileParallelism: false,
        },
      },
      {
        optimizeDeps: platformDependencies,
        test: {
          name: "platform-webkit",
          // Only these tests run in WebKit besides Chrome (QA-6), those of SRT
          // decoding and automatic encoding among them.
          include: [
            "src/platform/automatic-encoding.test.ts",
            "src/platform/can-play-type.test.ts",
            "src/platform/charset-detector.test.ts",
            "src/platform/subtitle-encodings.test.ts",
            "src/platform/text-decoding.test.ts",
            "src/platform/video-errors.test.ts",
          ],
          browser: browser("webkit"),
          // A persistent context is one page: Vitest ignores the option when
          // files run in parallel.
          fileParallelism: false,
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
          // Each case starts a linter, a dependency scan or a type check.
          testTimeout: slowTestTimeout,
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
