// What a tab does when an update meets it halfway: another page holds the database,
// the data is newer than the app, a file of the app is gone. On two production
// builds with the real service worker and storage (QA-12, BUILD-15, BUILD-16).
import type { Page } from "@playwright/test";

import { chooseUi, expectUi } from "./fixtures/app-menu.ts";
import { entryScript, uiChunk } from "./fixtures/build.ts";
import { loggedError } from "./fixtures/logged.ts";
import { untilAppIsStored } from "./fixtures/service-worker.ts";
import { storedIn } from "./fixtures/storage.ts";
import { expect, test } from "./fixtures/update-server.ts";
import {
  countLoads,
  expectVersion,
  reloadFromServer,
} from "./fixtures/update-steps.ts";

test.use({ serviceWorkers: "allow" });

/**
 * Has the next document of `page` run no script of the app for 3 s after it has every
 * file, which is long enough for a takeover. The tab has used up the reloads that
 * other causes would give it (BUILD-15).
 */
const startLate = (page: Page) =>
  page.addInitScript(() => {
    if (sessionStorage.getItem("quinoa.test-late")) return;
    sessionStorage.setItem("quinoa.test-late", "done");
    sessionStorage.setItem("quinoa.reload-causes", "newer-data missing-file");
    document.addEventListener("readystatechange", () => {
      if (document.readyState !== "interactive") return;
      const end = performance.now() + 3000;
      while (performance.now() < end);
    });
  });

/** The Notice of STORE-16. */
const notSaved = (page: Page) =>
  page.getByRole("alert").filter({ hasText: "will not be saved" });

/**
 * Keeps a connection to the database of the app open in `page`, which is no page of
 * the app and does not care about another version.
 */
async function holdDatabase(page: Page) {
  // Not on the server: only the origin matters, whose storage the page may use.
  await page.route("**/holder", (route) =>
    route.fulfill({ contentType: "text/html", body: "" }),
  );
  await page.goto("/holder");
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("quinoa");
        request.onsuccess = () => {
          Object.assign(window, { quinoaConnection: request.result });
          resolve();
        };
        request.onerror = () => reject(request.error);
      }),
  );
}

/** When the page has last learned that its database is held back. */
type BlockedWindow = Window & { quinoaBlockedAt?: number };

/** Notes in `page`, from its next load on, when an opening is blocked. */
const noteBlocked = (page: Page) =>
  page.addInitScript(() => {
    const { open } = IDBFactory.prototype;
    IDBFactory.prototype.open = function (...args) {
      const request = open.apply(this, args);
      request.addEventListener("blocked", () => {
        (window as BlockedWindow).quinoaBlockedAt = performance.now();
      });
      return request;
    };
  });

/** Milliseconds between that and the moment the page shows `text`, which it awaits. */
async function shownAfterBlocked(page: Page, text: string): Promise<number> {
  const handle = await page.waitForFunction((text) => {
    const { quinoaBlockedAt } = window as BlockedWindow;
    return (
      quinoaBlockedAt !== undefined &&
      document.body.innerText.includes(text) &&
      performance.now() - quinoaBlockedAt
    );
  }, text);
  return (await handle.jsonValue()) as number;
}

/** Chrome's own message about a script that a page does not get. */
const NOT_LOADED =
  /^console error: Failed to load resource: (net::ERR_FAILED|the server responded with a status of 404) /;

/**
 * What a page reports whose UI is gone with the old version. Its log has it, but the
 * page does not show it, as it is about to go.
 */
const MISSING_UI = [
  NOT_LOADED,
  /^uncaught error: Failed to fetch dynamically imported module: \S+$/,
  loggedError(
    "app.unexpected-error",
    /TypeError: Failed to fetch dynamically imported module: /,
  ),
];

/**
 * How long a page may take to come back with the new version: a reload waits up to
 * 3 s for the takeover (BUILD-13), and Chrome can need longer for it.
 */
const TAKEOVER = { timeout: 15_000 };

test("asks to close other windows once one has held the storage back for 3 s, until it is closed", async ({
  page,
  context,
  server,
}) => {
  await page.goto("/");
  await untilAppIsStored(page);
  const holder = await context.newPage();
  await holdDatabase(holder);
  await noteBlocked(page);
  server.release();
  const text = "Close other Quinoa windows";

  await reloadFromServer(page);

  // Counted in the page, whose clock is the one that the 3 s run on.
  expect(await shownAfterBlocked(page, text)).toBeGreaterThanOrEqual(3000);
  const notice = page.getByRole("status").filter({ hasText: text });
  await expect(notice).toBeVisible();
  await expectVersion(page, "new");

  await holder.close();

  await expect(notice).toHaveCount(0);
  await chooseUi(page, "Desktop");
  await expect
    .poll(() => storedIn(page, "app-settings"))
    .toMatchObject([{ ui: "desktop" }]);
  await expect(notSaved(page)).toHaveCount(0);
});

test("reloads an old version once for newer data, and goes on without saving unless the new version can take over", async ({
  page,
  context,
  server,
  guard,
}) => {
  await page.goto("/");
  await untilAppIsStored(page);
  await page.reload();
  await expectVersion(page, "old");
  // So the new version cannot be installed yet.
  const letInstall = server.hold("/sw.js");
  server.release();
  const second = await context.newPage();
  await second.goto("/");
  await expectVersion(second, "old");
  const loads = countLoads(page);

  await reloadFromServer(second);

  await expect(notSaved(page)).toBeVisible();
  // One to give the storage up (BUILD-14), and one for the data it then met.
  expect(loads()).toBe(2);
  await expectVersion(page, "old");
  await expectVersion(second, "new");
  guard.allow(loggedError("store.settings-not-saved", /NewerDataError/));

  letInstall();
  await expect(
    page.getByRole("status").filter({ hasText: "New version available" }),
  ).toBeVisible();
  expect(loads()).toBe(2);
  const third = await context.newPage();
  const thirdLoads = countLoads(third);

  await third.goto("/");

  // The first one was still the old version, which let the new one take over. Its UI
  // may still be on the way then, and gone with that version.
  MISSING_UI.forEach(guard.allow);
  await expect.poll(thirdLoads, TAKEOVER).toBe(2);
  await expectVersion(third, "new");
  await expect(notSaved(third)).toHaveCount(0);
  await expect.poll(loads, TAKEOVER).toBe(3);
  await expectVersion(page, "new");
  await expect(notSaved(page)).toHaveCount(0);
});

test("reloads an old page that starts only after the new version has taken over", async ({
  page,
  context,
  server,
  guard,
}) => {
  await page.goto("/");
  await untilAppIsStored(page);
  server.release();
  await page.reload();
  await expect(page.getByRole("status")).toContainText("New version available");
  const late = await context.newPage();
  const loads = countLoads(late);
  await startLate(late);
  await late.goto("/", { waitUntil: "commit" });
  await page.bringToFront();

  await page.getByRole("button", { name: "Reload" }).click();

  await expect.poll(loads, TAKEOVER).toBe(2);
  await expectVersion(late, "new");
  expect(loads()).toBe(2);
  // Of the page that has left.
  MISSING_UI.forEach(guard.allow);
  guard.allow(loggedError("store.settings-not-saved", /NewerDataError/));
});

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
  let refused = 0; // How often refuse(), which arms an abort of the script, hit.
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
