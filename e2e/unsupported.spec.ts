// The static page of ERR-13, on the production build.
import { t } from "../src/ui/shared/messages.ts";
import { OPTIONAL_APIS, REQUIRED_APIS } from "./data/apis.ts";
import { uiChunk } from "./fixtures/build.ts";
import { recordRequests, shownAfter } from "./fixtures/pages.ts";
import { expect, test } from "./fixtures/test.ts";

/** When the stylesheet shows the page without help from the script. */
const CSS_DELAY_MS = 10_000;

/** How long a slow network holds the entry script back: a few seconds. */
const SCRIPT_HOLD_MS = 5000;

for (const { api, remove } of REQUIRED_APIS) {
  test(`is shown at once, and no UI is loaded, without ${api}`, async ({
    context,
    page,
  }) => {
    await remove(context);
    const requested = recordRequests(page);

    await page.goto("/");

    // Sooner than the stylesheet would do it: the check of the script did.
    expect(await shownAfter(page)).toBeLessThan(CSS_DELAY_MS);
    await expect(
      page.getByRole("heading", { name: t("unsupported.title") }),
    ).toBeVisible();
    await expect(page.getByRole("listitem")).toHaveText([
      t("unsupported.chrome"),
      t("unsupported.edge"),
    ]);
    // A UI requested by mistake would be on its way by now.
    await page.waitForLoadState("networkidle");
    expect(requested).not.toContain(uiChunk("desktop"));
    expect(requested).not.toContain(uiChunk("mobile"));
    await expect(page.getByRole("main", { includeHidden: true })).toHaveCount(
      0,
    );
  });
}

// A browser too old to parse the script, or a script that never arrived, leaves
// only the stylesheet to speak.
test("is shown by the stylesheet alone when the script cannot run", async ({
  context,
  page,
  guard,
}) => {
  await context.route("**/assets/*.js", (route) => route.abort());
  // Chrome reports each aborted load, of the entry script and of the chunks it
  // preloads; no other failure is let through.
  guard.allow(
    /^console error: Failed to load resource: net::ERR_FAILED \([^ ]*\/assets\/[\w-]+\.js\)$/,
  );

  await page.goto("/");

  // Not before its delay, so that a supported browser never flashes it.
  expect(await shownAfter(page)).toBeGreaterThanOrEqual(CSS_DELAY_MS);
  await expect(page.getByRole("listitem")).toHaveText([
    t("unsupported.chrome"),
    t("unsupported.edge"),
  ]);
});

test("is not shown while the script of a supported browser is slow to load", async ({
  context,
  page,
}) => {
  await context.route("**/assets/index-*.js", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, SCRIPT_HOLD_MS));
    // Not continue(): any other route for the script still gets its turn.
    await route.fallback();
  });

  // Any later state of the navigation would wait for the held script.
  await page.goto("/", { waitUntil: "commit" });

  // Looks at every frame until the app is there, so also while the script is
  // held back.
  const first = await page.waitForFunction(() => {
    const section = document.querySelector("#unsupported");
    if (section && getComputedStyle(section).visibility === "visible") {
      return { seen: "unsupported page", after: performance.now() };
    }
    return (
      document.querySelector("main") !== null && {
        seen: "app",
        after: performance.now(),
      }
    );
  });

  const { seen, after } = (await first.jsonValue()) as {
    seen: string;
    after: number;
  };
  expect(seen).toBe("app");
  // Without the hold the test would prove nothing.
  expect(after).toBeGreaterThanOrEqual(SCRIPT_HOLD_MS);
});

for (const { api, remove } of OPTIONAL_APIS) {
  test(`is not shown, and the app starts, without ${api}`, async ({
    context,
    page,
  }) => {
    await remove(context);

    await page.goto("/");

    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.locator("#unsupported")).toHaveCount(0);
  });
}
