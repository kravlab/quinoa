// The production headers as the test server sends them, and the file that gives
// them to the static host (BUILD-5, BUILD-21, QA-10).
import { readFileSync } from "node:fs";

import { buildFile } from "./fixtures/build.ts";
import { expect, test } from "./fixtures/test.ts";

for (const path of ["/", "/index.html"]) {
  test(`serves ${path} with the production headers`, async ({ request }) => {
    const headers = (await request.get(path)).headers();

    expect(headers["cache-control"]).toBe("no-cache");
    // The app must not depend on them, and every other test runs without.
    expect(headers["cross-origin-opener-policy"]).toBeUndefined();
    expect(headers["cross-origin-embedder-policy"]).toBeUndefined();
  });
}

test("serves the service worker, always checked for a new one", async ({
  request,
}) => {
  const response = await request.get("/sw.js");

  expect(response.ok()).toBe(true);
  expect(response.headers()["cache-control"]).toBe("no-cache");
});

test("serves the manifest that the page names, always checked for a new one", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const link = page.locator('link[rel="manifest"]');
  await expect(link).toHaveAttribute("href", "/manifest.webmanifest");

  const response = await request.get("/manifest.webmanifest");

  expect(response.ok()).toBe(true);
  const headers = response.headers();
  expect(headers["content-type"]).toMatch(/^application\/manifest\+json\b/);
  expect(headers["cache-control"]).toBe("no-cache");
});

// Only the build has the name; the other fields are in vite-pwa.test.ts.
test("names the app Quinoa in the manifest (BUILD-17)", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();

  expect(manifest).toMatchObject({ name: "Quinoa", short_name: "Quinoa" });
});

test("ships the header file with the build", () => {
  const file = readFileSync(buildFile("_headers"), "utf8");

  expect(file).toContain("/index.html\n  Cache-Control: no-cache\n");
});
