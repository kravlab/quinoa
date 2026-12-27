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
 * route for scripts asks the server from outside the browser.
 */
export async function goOffline(context: BrowserContext) {
  await context.route("**/*", (route) => route.abort("internetdisconnected"));
  await context.setOffline(true);
}
