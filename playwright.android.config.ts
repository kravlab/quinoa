// The smoke suite in Chrome on an Android emulator (QA-15), apart from
// playwright.config.ts because the gate has no device. It runs against the build
// that is already in dist: `pnpm android:smoke`.
import { defineConfig } from "@playwright/test";

import { PREVIEW_URL, previewServer } from "./scripts/preview-server.ts";

/**
 * How many times longer than in CI everything may take. For an emulator without
 * hardware acceleration, set QUINOA_ANDROID_TIMEOUT_SCALE to 10 or more.
 */
const scale = Number(process.env["QUINOA_ANDROID_TIMEOUT_SCALE"] || 1);

export default defineConfig({
  testDir: "e2e/android",
  forbidOnly: Boolean(process.env["CI"]),
  // There is one device, and its Chrome has one browser context.
  workers: 1,
  // A test that passes only on a second try is a defect, not a pass.
  retries: 0,
  // The time of a test includes the start of Chrome.
  timeout: scale * 120_000,
  expect: { timeout: scale * 20_000 },
  use: {
    baseURL: PREVIEW_URL,
    trace: "off",
    // As in playwright.config.ts: only the test of the service worker allows it.
    serviceWorkers: "block",
    // Neither emulates anything here. isMobile tells the fixtures that this is a
    // phone, and without hasTouch Playwright refuses to tap.
    isMobile: true,
    hasTouch: true,
  },
  webServer: previewServer,
});
