// What tests do with a page and look at in it.
import type { Page, Worker } from "@playwright/test";

import { probeWorkerScript } from "./build.ts";

/**
 * Starts a Worker of the build, under its production headers, and keeps it, so
 * that a test can plant a problem inside one. The start check's own probe is
 * gone too soon for that.
 */
export async function startWorker(page: Page): Promise<Worker> {
  const script = probeWorkerScript();
  // The app starts a Worker of its own, for the dictionaries, at any moment.
  const started = page.waitForEvent(
    "worker",
    (worker) => new URL(worker.url()).pathname === script,
  );
  await page.evaluate((url) => {
    new Worker(url, { type: "module" });
  }, script);
  return started;
}

/** The URL paths that `page` requests from now on, in a list that grows. */
export function recordRequests(page: Page): string[] {
  const paths: string[] = [];
  page.on("request", (request) => {
    paths.push(new URL(request.url()).pathname);
  });
  return paths;
}

/** Counts the documents that `page` loads from now on, each reload included. */
export function countLoads(page: Page): () => number {
  let loads = 0;
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) loads += 1;
  });
  return () => loads;
}

/**
 * Milliseconds from the start of the navigation until the unsupported page was
 * visible; it waits for that. Measured in the page, whose clock the delay of
 * the stylesheet runs on, so that a slow test run cannot blur the two.
 */
export async function shownAfter(page: Page): Promise<number> {
  const handle = await page.waitForFunction(() => {
    const section = document.querySelector("#unsupported");
    return (
      section !== null &&
      getComputedStyle(section).visibility === "visible" &&
      performance.now()
    );
  });
  return (await handle.jsonValue()) as number;
}
