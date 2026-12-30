// The one answer to which Chrome the browser tests run in, for Vitest and
// Playwright alike.

/**
 * The browser channel of a test run: branded Chrome by default, as in CI; a
 * developer without it can set QUINOA_BROWSER_CHANNEL=chromium to use the
 * bundled browser (QA-5). An empty variable names none, so it counts as unset.
 */
export function browserChannel(
  env: Record<string, string | undefined> = process.env,
): string {
  return env["QUINOA_BROWSER_CHANNEL"] || "chrome";
}
