// Collects what must never happen while the app runs (QA-10).
import type { BrowserContext } from "@playwright/test";

/** What a test may ask of the guard. */
export interface Guard {
  /** Everything reported so far that no allow() covers. */
  problems(): string[];
  /**
   * Lets through a problem that the test causes on purpose. The pattern should
   * match that one problem and nothing else.
   */
  allow(pattern: RegExp): void;
  /**
   * Resolves when what the open pages had queued has run and its reports have
   * arrived, so that a problem of a test's last moment still counts.
   */
  settle(): Promise<void>;
}

/**
 * Appended to the script of the service worker, because Chrome tells Playwright
 * nothing of what that worker does not catch.
 */
const SERVICE_WORKER_REPORTER = `
;if (globalThis.ServiceWorkerGlobalScope) {
  const report = (cause) =>
    console.error("uncaught in the service worker: " + cause);
  addEventListener("error", (event) => report(event.error ?? event.message));
  addEventListener("unhandledrejection", (event) => report(event.reason));
}
`;

/**
 * `script` with the guard's service worker reporter at its end. Every route that
 * fulfills the script of the service worker, and every server whose scripts the
 * guard does not intercept, must send this, or that worker goes unwatched.
 */
export function withServiceWorkerReporter(script: string): string {
  return script + SERVICE_WORKER_REPORTER;
}

/**
 * Listens to every page of `context`, from before the first one opens. Without
 * `interceptScripts` it changes no script on its way, and so hears of an
 * uncaught error in the service worker only if the server sends its script
 * through withServiceWorkerReporter().
 */
export async function watchForProblems(
  context: BrowserContext,
  { interceptScripts = true }: { readonly interceptScripts?: boolean } = {},
): Promise<Guard> {
  const reported: string[] = [];
  const allowed: RegExp[] = [];

  // Pages, their Workers and the service worker all arrive here. Chrome's own
  // messages, such as a failed load, are errors of this kind too. Not covered:
  // a request of the running service worker that fails, of which Chrome says
  // nothing here.
  context.on("console", (message) => {
    if (message.type() !== "error") return;
    const { url } = message.location();
    reported.push(`console error: ${message.text()} (${url})`);
  });
  // Uncaught errors and unhandled rejections, of pages and of Workers.
  context.on("weberror", (error) => {
    reported.push(`uncaught error: ${error.error().message}`);
  });
  // The response keeps its status and headers. A route that a test adds for the
  // script of the service worker runs instead of this one, so it must fall back
  // to it, or fulfill the script through withServiceWorkerReporter().
  if (interceptScripts) {
    await context.route("**/sw.js", async (route) => {
      const response = await route.fetch();
      const script = await response.text();
      await route.fulfill({
        response,
        body: withServiceWorkerReporter(script),
      });
    });
  }

  return {
    problems: () =>
      reported.filter((problem) => !allowed.some((p) => p.test(problem))),
    allow: (pattern) => void allowed.push(pattern),
    async settle() {
      // A timer of each page runs after those already queued, and the answer
      // of evaluate() arrives after the reports sent before it. A page that the
      // test closed has nothing more to say.
      await Promise.all(
        context
          .pages()
          .map((page) =>
            page
              .evaluate(() => new Promise((done) => setTimeout(done)))
              .catch(() => undefined),
          ),
      );
    },
  };
}
