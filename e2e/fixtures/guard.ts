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

/** The function each page gets for handing its violations to the test. */
const REPORT = "quinoaReportViolation";

/**
 * Appended to every script, because no init script reaches a Worker and Chrome
 * tells Playwright nothing of a Worker's violations, nor of what the service
 * worker does not catch. It does nothing in a page.
 */
const WORKER_REPORTER = `
;if (globalThis.WorkerGlobalScope) {
  addEventListener("securitypolicyviolation", (event) => {
    console.error(
      "CSP violation in a Worker: " +
        event.effectiveDirective + " blocked " + event.blockedURI,
    );
  });
}
;if (globalThis.ServiceWorkerGlobalScope) {
  const report = (cause) =>
    console.error("uncaught in the service worker: " + cause);
  addEventListener("error", (event) => report(event.error ?? event.message));
  addEventListener("unhandledrejection", (event) => report(event.reason));
}
`;

/**
 * `script` with the guard's Worker reporter at its end. Every route that
 * fulfills a script, and every server whose scripts the guard does not intercept,
 * must send this, or a Worker running it goes unwatched.
 */
export function withWorkerReporter(script: string): string {
  return script + WORKER_REPORTER;
}

/**
 * Listens to every page of `context`, from before the first one opens. Without
 * `interceptScripts` it changes no script on its way, and so hears of a CSP
 * violation in a Worker or an uncaught error in the service worker only if the
 * server sends the scripts through withWorkerReporter().
 */
export async function watchForProblems(
  context: BrowserContext,
  { interceptScripts = true }: { readonly interceptScripts?: boolean } = {},
): Promise<Guard> {
  const reported: string[] = [];
  const allowed: RegExp[] = [];

  // Pages, their Workers and the service worker all arrive here. Chrome's own
  // messages, such as a failed load or a page's CSP refusal, are errors of this
  // kind too. Not covered: a request of the running service worker that fails,
  // of which Chrome says nothing here.
  context.on("console", (message) => {
    if (message.type() !== "error") return;
    const { url } = message.location();
    reported.push(`console error: ${message.text()} (${url})`);
  });
  // Uncaught errors and unhandled rejections, of pages and of Workers.
  context.on("weberror", (error) => {
    reported.push(`uncaught error: ${error.error().message}`);
  });
  await context.exposeFunction(REPORT, (violation: string) => {
    reported.push(violation);
  });
  await context.addInitScript((report) => {
    document.addEventListener("securitypolicyviolation", (event) => {
      const send = (window as unknown as Record<string, (v: string) => void>)[
        report
      ];
      send?.(
        `CSP violation: ${event.effectiveDirective} blocked ${event.blockedURI}`,
      );
    });
  }, REPORT);
  // The response keeps its status and headers, so the Worker runs under the
  // policy the server gave it. A route that a test adds for a script runs
  // instead of this one, so it must fall back to it, or fulfill the script
  // through withWorkerReporter().
  if (interceptScripts) {
    await context.route("**/*.js", async (route) => {
      const response = await route.fetch();
      const script = await response.text();
      await route.fulfill({ response, body: withWorkerReporter(script) });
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
