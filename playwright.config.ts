// End-to-end tests (QA-10, QA-14). They run against `vite preview` of the build
// that is already in dist, which sends the headers of headers.json; building is
// the gate's earlier step.
import { defineConfig, devices } from "@playwright/test";

import { browserChannel } from "./scripts/browser-channel.ts";
import { PREVIEW_URL, previewServer } from "./scripts/preview-server.ts";

const channel = browserChannel();

/** The tests that need the second build. */
const UPDATE_TESTS = "update*.spec.ts";

/** The tests for an Android device, which playwright.android.config.ts runs. */
const ANDROID_TESTS = "**/e2e/android/**";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env["CI"]),
  // A test that passes only on a second try is a defect, not a pass.
  retries: 0,
  // No service worker, so that a test gets its files from the build and not from
  // a cache, and does not download the whole app; the tests of the service worker
  // allow it. The app then registers in vain, which Playwright only warns of.
  use: { baseURL: PREVIEW_URL, trace: "off", serviceWorkers: "block" },
  projects: [
    {
      name: "desktop",
      testIgnore: [UPDATE_TESTS, ANDROID_TESTS],
      use: { ...devices["Desktop Chrome"], channel },
    },
    // Touch and a mobile viewport, which also make the primary pointer coarse.
    {
      name: "mobile",
      testIgnore: [UPDATE_TESTS, ANDROID_TESTS],
      use: { ...devices["Pixel 7"], channel },
    },
    // The update to a second build, which is made only for these tests (QA-12). On
    // one device: what differs is how a Notice looks, which component tests show.
    { name: "new-version", testMatch: "new-version.setup.ts" },
    {
      name: "update",
      testMatch: UPDATE_TESTS,
      dependencies: ["new-version"],
      use: { ...devices["Desktop Chrome"], channel },
    },
  ],
  webServer: previewServer,
});
