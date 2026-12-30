// What a tab does when an update meets it halfway and a file of the app is gone:
// its entry script, or the chunk of its UI. On two production builds with the real
// service worker and storage (QA-12, BUILD-15).
import { expectUi } from "./fixtures/app-menu.ts";
import { entryScript, uiChunk } from "./fixtures/build.ts";
import { countLoads } from "./fixtures/pages.ts";
import { expect, test } from "./fixtures/update-server.ts";
import {
  expectVersion,
  MISSING_UI,
  NOT_LOADED,
} from "./fixtures/update-steps.ts";

test.use({ serviceWorkers: "allow" });

test("reloads once for an entry script that is gone with the old version, and starts the new one", async ({
  page,
  server,
  guard,
}) => {
  const script = entryScript();
  const letAnswer = server.hold(script);
  const loads = countLoads(page);
  const asked = page.waitForRequest(`**${script}`);
  await page.goto("/", { waitUntil: "commit" });
  await asked;
  server.release();
  const answered = page.waitForResponse(`**${script}`);

  letAnswer();

  // The premise: the new version has no file of this name.
  expect((await answered).status()).toBe(404);
  await expect.poll(loads).toBe(2);
  await expectVersion(page, "new");
  expect(loads()).toBe(2);
  guard.allow(NOT_LOADED);
});

test("does not reload again for an entry script that stays gone, until the app has started", async ({
  page,
  guard,
}) => {
  guard.allow(NOT_LOADED);
  const loads = countLoads(page);
  const script = `**${entryScript()}`;
  let refused = 0; // How many requests for the script have been aborted.
  /** Has every request for the script aborted, until the route is taken off. */
  const refuse = () =>
    page.route(script, async (route) => {
      await route.abort();
      refused += 1;
    });
  await refuse();
  await page.goto("/", { waitUntil: "commit" });
  await expect.poll(() => refused).toBe(2);
  // A page that reloads does so as soon as it hears of the script.
  await page.waitForLoadState("load");
  expect(loads()).toBe(2);

  await page.unroute(script);
  await page.reload();
  await expectUi(page, "desktop");
  await refuse();
  await page.reload({ waitUntil: "commit" });

  // The one of the test, and one that is allowed again.
  await expect.poll(loads).toBe(5);
  await expect.poll(() => refused).toBe(4);
});

test("reloads once for a file that is gone with the old version, and starts the new one", async ({
  page,
  server,
  guard,
}) => {
  const chunk = uiChunk("desktop");
  const letAnswer = server.hold(chunk);
  const loads = countLoads(page);
  const asked = page.waitForRequest(`**${chunk}`);
  await page.goto("/", { waitUntil: "commit" });
  await asked;
  server.release();
  const answered = page.waitForResponse(`**${chunk}`);

  letAnswer();

  // The premise: the new version has no file of this name.
  expect((await answered).status()).toBe(404);
  await expect.poll(loads).toBe(2);
  await expectUi(page, "desktop");
  await expectVersion(page, "new");
  expect(loads()).toBe(2);
  MISSING_UI.forEach(guard.allow);
});
