// The `test` of the Android smoke suite: the one of every end-to-end test, guard
// included, in the Chrome of an attached device (QA-10, QA-15).
import type { AndroidDevice } from "@playwright/test";

import {
  connectDevice,
  launchChrome,
  openTunnel,
} from "../../scripts/android-device.ts";
import { PREVIEW_PORT } from "../../scripts/preview-server.ts";
import { expect, test as base } from "../fixtures/test.ts";

/** What a test gets beside the fixtures of every end-to-end test. */
interface TestFixtures {
  /** The device, with the preview server on its localhost. */
  device: AndroidDevice;
}

/** What all tests of the run share. */
interface WorkerFixtures {
  attachedDevice: AndroidDevice;
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  attachedDevice: [
    // Playwright wants the pattern although nothing is taken from it.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const device = await connectDevice();
      await use(device);
      await device.close();
    },
    { scope: "worker" },
  ],

  device: async ({ attachedDevice }, use, testInfo) => {
    await openTunnel(attachedDevice, PREVIEW_PORT);

    await use(attachedDevice);

    // Playwright takes its own screenshots only in contexts that it made. This one
    // is of the whole screen, with what the system may have put over the page, and
    // is there too when Chrome did not start.
    if (testInfo.status !== testInfo.expectedStatus) {
      const path = testInfo.outputPath("screen.png");
      await attachedDevice.screenshot({ path });
      await testInfo.attach("screen", { path, contentType: "image/png" });
    }
  },

  // Fresh for each test (QA-17), although Android has only this one context. It is
  // not closed, for the screenshot above; the next launch stops this Chrome.
  context: async ({ device, baseURL, hasTouch, serviceWorkers }, use) => {
    const options = { baseURL, hasTouch, serviceWorkers };
    await use(await launchChrome(device, options));
  },
});

export { expect };
