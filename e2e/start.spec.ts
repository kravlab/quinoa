// What a start in a supported browser does, on the production build.
import { buildVersion } from "../scripts/build-version.ts";
import { chooseInAppMenu } from "./fixtures/app-menu.ts";
import { uiChunk } from "./fixtures/build.ts";
import { loggedError } from "./fixtures/logged.ts";
import { recordRequests } from "./fixtures/pages.ts";
import { expect, test } from "./fixtures/test.ts";

test("loads the UI of the primary pointer", async ({ page, isMobile }) => {
  await page.goto("/");

  // The premise of the mobile project (QA-14): its emulated device has a coarse
  // primary pointer, so no setting and no stub has to choose the UI for it.
  expect(
    await page.evaluate(() => matchMedia("(pointer: coarse)").matches),
  ).toBe(isMobile);
  await expect(page.getByRole("main")).toHaveAttribute(
    "data-ui",
    isMobile ? "mobile" : "desktop",
  );
});

test("downloads only the UI it picks, of the two in the build", async ({
  page,
  isMobile,
}) => {
  // uiChunk() throws unless the build holds exactly one script with that UI.
  const desktop = uiChunk("desktop");
  const mobile = uiChunk("mobile");
  const requested = recordRequests(page);

  await page.goto("/");

  await expect(page.getByRole("main")).toBeVisible();
  // A second UI requested by mistake would be on its way by now.
  await page.waitForLoadState("networkidle");
  expect(requested).toContain(isMobile ? mobile : desktop);
  expect(requested).not.toContain(isMobile ? desktop : mobile);
});

test("reloads once for a UI that cannot be downloaded, and then reports it as an uncaught error", async ({
  context,
  page,
  guard,
  isMobile,
}) => {
  await context.route(
    `**${uiChunk(isMobile ? "mobile" : "desktop")}`,
    (route) => route.abort(),
  );
  let pages = 0;
  page.on("framenavigated", () => (pages += 1));
  /** Which of these pages had an uncaught error, and which one logged it. */
  const failed: number[] = [];
  const logged: number[] = [];
  page.on("pageerror", () => failed.push(pages));
  page.on("console", (message) => {
    if (message.text().startsWith("app.unexpected-error")) logged.push(pages);
  });

  await page.goto("/");

  // The first page need not live long enough to tell of its own (BUILD-15).
  await expect.poll(() => failed).toContain(2);
  await expect.poll(() => logged).toContain(2);
  // A third page would be on its way by now.
  await page.waitForLoadState("networkidle");
  expect(pages).toBe(2);
  const failedImport =
    /^uncaught error: Failed to fetch dynamically imported module: \S+$/;
  // The app's own handlers already listen, and its Logger takes it (ERR-14).
  const loggedImport = loggedError(
    "app.unexpected-error",
    /TypeError: Failed to fetch dynamically imported module: /,
  );
  await expect
    .poll(() => guard.problems())
    .toEqual(
      expect.arrayContaining([
        expect.stringMatching(failedImport),
        expect.stringMatching(loggedImport),
      ]),
    );
  guard.allow(failedImport);
  guard.allow(loggedImport);
  guard.allow(/^console error: Failed to load resource: net::ERR_FAILED /);
});

test.describe("with service workers", () => {
  test.use({ serviceWorkers: "allow" });

  test("starts without its service worker when that cannot be downloaded, and reports it", async ({
    context,
    page,
    guard,
  }) => {
    await context.route("**/sw.js", (route) => route.abort());

    await page.goto("/");

    const logged = loggedError(
      "app.unexpected-error",
      /TypeError: Failed to register a ServiceWorker /,
    );
    await expect
      .poll(() => guard.problems())
      .toContainEqual(expect.stringMatching(logged));
    guard.allow(logged);
    guard.allow(
      /^console error: An unknown error occurred when fetching the script\. /,
    );
    await expect(page.getByRole("main")).toBeVisible();
  });
});

// Every check of ERR-19 passes in an unmodified Chrome, on the production build.
test("leaves nothing of the unsupported page behind", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.locator("#unsupported")).toHaveCount(0);
});

// The build is that of the commit which is checked out (BUILD-23).
test("shows the version of the build in About", async ({ page }) => {
  await page.goto("/");

  await chooseInAppMenu(page, "About");

  await expect(page.getByRole("region", { name: "About" })).toContainText(
    buildVersion(process.cwd()),
  );
});

// Chrome asks for /favicon.ico where a page names no icon, which the build does
// not have: a console error in every start.
test("names an icon that the server has", async ({ page, request }) => {
  await page.goto("/");

  const href = await page.locator('link[rel="icon"]').getAttribute("href");
  expect(href).toMatch(/^\//);
  expect((await request.get(href ?? "")).ok()).toBe(true);
});
