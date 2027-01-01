// The service worker of the build, for the tests that allow it, and the network
// that it stands in for (BUILD-7).
import type { BrowserContext, Page } from "@playwright/test";

import { expect } from "./test.ts";

/**
 * Waits until the service worker that the first launch registers has the whole app
 * and answers the next load of `page`.
 */
export async function untilAppIsStored(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        return registration?.active?.state;
      }),
    )
    .toBe("activated");
}

/**
 * Takes the network away, for good. setOffline() alone is not enough: the guard's
 * route for the script of the service worker asks the server from outside the
 * browser.
 */
export async function goOffline(context: BrowserContext) {
  await context.route("**/*", (route) => route.abort("internetdisconnected"));
  await context.setOffline(true);
}

/**
 * Follows the service worker that is activated now, whatever replaces it, through the
 * debugger of `page`. `status` tells whether it runs, in the words of the debugger, and
 * `stop` stops it, as Chrome does by itself with one that has nothing to do.
 */
export async function followActiveWorker(page: Page) {
  const session = await page.context().newCDPSession(page);
  let id: string | undefined;
  let status: string | undefined;
  session.on("ServiceWorker.workerVersionUpdated", ({ versions }) => {
    for (const version of versions) {
      if (version.status === "activated") id ??= version.versionId;
      if (version.versionId === id) status = version.runningStatus;
    }
  });
  await session.send("ServiceWorker.enable");
  await expect.poll(() => id).toBeDefined();
  return {
    status: () => status,
    stop: async () => {
      if (id) await session.send("ServiceWorker.stopWorker", { versionId: id });
    },
  };
}
