// Proof that the guard (QA-10) still hears of the service worker on the server of
// the tests of the update, on which the browser is to get every script as it is sent.
import { untilAppIsStored } from "./fixtures/service-worker.ts";
import { expect, test } from "./fixtures/update-server.ts";

test.use({ serviceWorkers: "allow" });

test("records an uncaught error of the service worker", async ({
  context,
  page,
  guard,
}) => {
  await page.goto("/");
  await untilAppIsStored(page);
  const [serviceWorker] = context.serviceWorkers();
  if (!serviceWorker) throw new Error("The service worker does not run.");

  await serviceWorker.evaluate(() => {
    setTimeout(() => {
      throw new Error("planted throw");
    });
  });

  await expect
    .poll(() => guard.problems())
    .toEqual([expect.stringMatching(/uncaught in .*: Error: planted throw/)]);
  guard.allow(/planted/);
});
