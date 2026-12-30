// Proof that the guard every test runs under (QA-10) sees each kind of problem
// and fails the test for it.
import type { BrowserContext, Page } from "@playwright/test";

import { removeSyncAccessHandle } from "./fixtures/api-removal.ts";
import type { Guard } from "./fixtures/guard.ts";
import { loggedError } from "./fixtures/logged.ts";
import { startWorker } from "./fixtures/pages.ts";
import { expect, test } from "./fixtures/test.ts";

/**
 * Breaks the policy inside a Worker and expects `guard` to record exactly that.
 * Shared, so that a Worker is watched the same whoever serves its script.
 */
async function expectWorkerViolationRecorded(
  page: Page,
  guard: Guard,
): Promise<void> {
  const worker = await startWorker(page);

  await worker.evaluate(() =>
    fetch("https://example.com/").catch(() => undefined),
  );

  await expect
    .poll(() => guard.problems())
    .toEqual([
      expect.stringMatching(
        /^console error: CSP violation in a Worker: connect-src blocked https:\/\/example\.com/,
      ),
    ]);
  guard.allow(/CSP violation in a Worker: connect-src/);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("main")).toBeVisible();
});

// The test.fail() cases show the failing itself: nothing in their bodies can
// fail, so only the guard can make them fail as expected.
test("fails a test that leaves a problem behind", async ({ page }) => {
  test.fail();

  await page.evaluate(() => console.error("planted"));
});

test("records a console error", async ({ page, guard }) => {
  await page.evaluate(() => console.error("planted"));

  await expect
    .poll(() => guard.problems())
    .toEqual([expect.stringMatching(/^console error: planted/)]);
  guard.allow(/planted/);
});

test("records an uncaught error and an unhandled rejection", async ({
  page,
  guard,
}) => {
  // The app catches both too and logs them (ERR-14).
  guard.allow(
    loggedError("app.unexpected-error", /Error: planted (throw|rejection)\n/),
  );

  // From timers: thrown in evaluate() itself, they would fail the call instead.
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error("planted throw");
    });
    setTimeout(() => void Promise.reject(new Error("planted rejection")));
  });

  await expect
    .poll(() => guard.problems())
    .toEqual([
      "uncaught error: planted throw",
      "uncaught error: planted rejection",
    ]);
  guard.allow(/planted/);
});

test("records a securitypolicyviolation of the page", async ({
  page,
  guard,
}) => {
  await page.evaluate(() => {
    const script = document.createElement("script");
    script.textContent = "void 0";
    document.head.append(script);
  });

  // The event itself, not only what Chrome happens to log about it.
  await expect
    .poll(() => guard.problems())
    .toContain("CSP violation: script-src-elem blocked inline");
  guard.allow(/^CSP violation: script-src-elem blocked inline$/);
  guard.allow(/^console error: Executing inline script violates/);
});

test("records a securitypolicyviolation of a Worker", async ({
  page,
  guard,
}) => {
  await expectWorkerViolationRecorded(page, guard);
});

// A removal fulfills the Worker's script itself, so the guard's route never runs.
test("records a securitypolicyviolation of a Worker whose script a test changed", async ({
  context,
  page,
  guard,
}) => {
  await removeSyncAccessHandle(context);
  await expectWorkerViolationRecorded(page, guard);
});

test("records a console error and an uncaught error of a Worker", async ({
  page,
  guard,
}) => {
  // The error also reaches the app's handlers, which log it (ERR-14).
  guard.allow(
    loggedError(
      "app.unexpected-error",
      /Error: Uncaught Error: planted throw in a Worker /,
    ),
  );
  const worker = await startWorker(page);

  await worker.evaluate(() => {
    console.error("planted in a Worker");
    setTimeout(() => {
      throw new Error("planted throw in a Worker");
    });
  });

  await expect
    .poll(() => guard.problems())
    .toEqual([
      expect.stringMatching(/^console error: planted in a Worker/),
      "uncaught error: planted throw in a Worker",
    ]);
  guard.allow(/planted/);
});

test.describe("with the service worker", () => {
  test.use({ serviceWorkers: "allow" });

  /** The service worker of the build, once it runs. */
  const running = async (context: BrowserContext) =>
    context.serviceWorkers()[0] ?? context.waitForEvent("serviceworker");

  test("records a console error of the service worker", async ({
    context,
    guard,
  }) => {
    const worker = await running(context);

    await worker.evaluate(() => console.error("planted"));

    await expect
      .poll(() => guard.problems())
      .toEqual([expect.stringMatching(/^console error: planted/)]);
    guard.allow(/planted/);
  });

  test("records an uncaught error and an unhandled rejection of the service worker", async ({
    context,
    guard,
  }) => {
    const worker = await running(context);

    await worker.evaluate(() => {
      setTimeout(() => {
        throw new Error("planted throw");
      });
      setTimeout(() => void Promise.reject(new Error("planted rejection")));
    });

    await expect
      .poll(() => guard.problems())
      .toEqual([
        expect.stringMatching(/uncaught in .*: Error: planted throw/),
        expect.stringMatching(/uncaught in .*: Error: planted rejection/),
      ]);
    guard.allow(/planted/);
  });

  test("records a securitypolicyviolation of the service worker", async ({
    context,
    guard,
  }) => {
    const worker = await running(context);

    await worker.evaluate(() =>
      fetch("https://example.com/").catch(() => undefined),
    );

    await expect
      .poll(() => guard.problems())
      .toEqual([
        expect.stringMatching(/connect-src blocked https:\/\/example\.com/),
      ]);
    guard.allow(/connect-src/);
  });
});

test("fails a test for a problem still on its way when it ends", async ({
  page,
}) => {
  test.fail();

  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error("planted late");
    });
  });
});
