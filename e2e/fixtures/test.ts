// The `test` every end-to-end test uses, so that none runs unguarded (QA-10).
// Each test still gets Playwright's own fresh context (QA-17).
import { expect, test as base } from "@playwright/test";

import { watchForProblems, type Guard } from "./guard.ts";

export const test = base.extend<{ guard: Guard; interceptsScripts: boolean }>({
  // Off only where the server sends the script of the service worker with the guard's
  // reporter already, as the browser must get every script untouched.
  interceptsScripts: [true, { option: true }],
  // Automatic: it applies whether or not a test names it.
  guard: [
    async ({ context, interceptsScripts }, use) => {
      const guard = await watchForProblems(context, {
        interceptScripts: interceptsScripts,
      });

      await use(guard);
      await guard.settle();
      // A script still being fetched must not fail a test that is over.
      await context.unrouteAll({ behavior: "ignoreErrors" });

      expect(guard.problems(), "problems reported by the browser").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
