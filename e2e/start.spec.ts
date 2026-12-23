// What a start in a supported browser does, on the production build.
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

test("reports a UI that cannot be downloaded as an uncaught error", async ({
  context,
  page,
  guard,
  isMobile,
}) => {
  await context.route(
    `**${uiChunk(isMobile ? "mobile" : "desktop")}`,
    (route) => route.abort(),
  );

  await page.goto("/");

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

// Every check of ERR-19 passes in an unmodified Chrome, on the production build.
test("leaves nothing of the unsupported page behind", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.locator("#unsupported")).toHaveCount(0);
});

// Chrome asks for /favicon.ico where a page names no icon, which the build does
// not have: a console error in every start.
test("names an icon that the server has", async ({ page, request }) => {
  await page.goto("/");

  const href = await page.locator('link[rel="icon"]').getAttribute("href");
  expect(href).toMatch(/^\//);
  expect((await request.get(href ?? "")).ok()).toBe(true);
});
