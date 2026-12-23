// End-to-end tests (QA-10, QA-14). They run against `vite preview` of the build
// that is already in dist, which sends the headers of headers.json; building is
// the gate's earlier step.
import { defineConfig, devices } from "@playwright/test";

// Branded Chrome by default, as in CI; a developer without it can set
// QUINOA_BROWSER_CHANNEL=chromium to use the bundled browser (QA-5).
const channel = process.env["QUINOA_BROWSER_CHANNEL"] || "chrome";

/** Fixed, so that the tests know where to go; a taken port stops the run. */
const port = 4173;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env["CI"]),
  // A test that passes only on a second try is a defect, not a pass.
  retries: 0,
  use: { baseURL, trace: "off" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel } },
    // Touch and a mobile viewport, which also make the primary pointer coarse.
    { name: "mobile", use: { ...devices["Pixel 7"], channel } },
  ],
  webServer: {
    command: `pnpm exec vite preview --port ${port} --strictPort`,
    url: baseURL,
    // Another server on the port could serve an old build.
    reuseExistingServer: false,
  },
});
