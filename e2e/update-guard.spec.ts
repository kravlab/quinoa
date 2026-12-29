// Proof that the guard (QA-10) still hears of the Workers on the server of the
// tests of the update, on which the browser is to get every script as it is sent.
import type { Worker } from "@playwright/test";

import { startWorker } from "./fixtures/pages.ts";
import { untilAppIsStored } from "./fixtures/service-worker.ts";
import { expect, test } from "./fixtures/update-server.ts";

test.use({ serviceWorkers: "allow" });

/** Breaks the policy of the app inside `worker`. */
const breakPolicy = (worker: Worker) =>
  worker.evaluate(() => fetch("https://example.com/").catch(() => undefined));

test("records a securitypolicyviolation of a Worker and of the service worker", async ({
  context,
  page,
  guard,
}) => {
  await page.goto("/");
  await untilAppIsStored(page);
  const [serviceWorker] = context.serviceWorkers();
  if (!serviceWorker) throw new Error("The service worker does not run.");

  await breakPolicy(await startWorker(page));
  await breakPolicy(serviceWorker);

  // The two reports differ only in the script that they name, at their end.
  const from = (script: string) =>
    expect.stringMatching(
      new RegExp(
        `^console error: CSP violation in a Worker: connect-src blocked https://example\\.com.*/${script}\\)$`,
      ),
    );
  await expect
    .poll(() => guard.problems().sort())
    .toEqual([from("assets/sync-access-probe-[\\w-]+\\.js"), from("sw\\.js")]);
  guard.allow(/CSP violation in a Worker: connect-src/);
});
