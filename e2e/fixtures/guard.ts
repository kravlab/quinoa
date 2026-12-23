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
 * tells Playwright nothing of a Worker's violations. It does nothing in a page.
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
`;

/**
 * `script` with the guard's Worker reporter at its end. Every route that
 * fulfills a script must send this, or a Worker running it goes unwatched.
 */
export function withWorkerReporter(script: string): string {
  return script + WORKER_REPORTER;
}

/** Listens to every page of `context`, from before the first one opens. */
export async function watchForProblems(
  context: BrowserContext,
): Promise<Guard> {
  const reported: string[] = [];
  const allowed: RegExp[] = [];

  // Pages and their Workers both arrive here. Chrome's own messages, such as a
  // failed load or a page's CSP refusal, are errors of this kind too.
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
  await context.route("**/*.js", async (route) => {
    const response = await route.fetch();
    const script = await response.text();
    await route.fulfill({ response, body: withWorkerReporter(script) });
  });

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
