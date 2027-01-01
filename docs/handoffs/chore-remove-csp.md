# Handoff: the app is served without a Content-Security-Policy

- Branch: `chore/remove-csp`
- Fixed point: `892d7fc`, the head of `main` that the work started from
- Specification: none of its own. The user ordered the policy removed from the whole app; BUILD-4 in
  [mvp-part-3.md](../specs/mvp-part-3.md) is withdrawn by it. Ticket: none

## What changed

| Part | Change |
| --- | --- |
| `headers.json` | The rule `/*` with the policy is gone. Only the headers of BUILD-5 are left |
| `docs/specs/mvp-part-3.md` | BUILD-4 stays as a line marked withdrawn, as `mvp.md` asks. BUILD-3, QA-10 and QA-13 no longer name it or its event |
| `e2e/fixtures/guard.ts` | No longer listens for violations. What is left of the reporter is for the service worker alone, so it is now `withServiceWorkerReporter()` and goes into `sw.js` only |
| `e2e/update-guard.spec.ts` | Proved with a violation that the guard hears of the Workers; proves it now with an uncaught error of the service worker |
| `tests/tooling/check-origin*` | Used the policy as a sample header; the sample is now `X-Frame-Options: DENY` |
| Comments | Those that gave the policy as their reason say only what is still true |

## Decisions

- Nothing replaces the policy, and no other security header was added.
- `?no-inline` of the icon in `index.html` stays, so that the icon remains a file of its own as before.
- Handoffs and closed tickets that name the policy record the past and stay as they are.
- ADR 0005 names the policy too, but is only in `feat/video-formats`. It is corrected there.
- The open issues #1, #4, #5, #6, #9, #10, #11 and #15 still name the policy or BUILD-4. They were not edited.

## Risks, and what to look at

- **BUILD-6 (requests to the own origin only) has no automatic check any more.** The browser refused such a request, and
  the guard failed the test that caused it. The code in `src` makes no request by `fetch`, `XMLHttpRequest`, `WebSocket`
  or `sendBeacon` outside its tests; a dependency that starts to make one would go unnoticed.
- **Before the merge: turn off the web analytics that Cloudflare adds to the pages.** On a preview of another branch that
  still sends the policy, the page of the app held a script from `static.cloudflareinsights.com` that is not in the
  repository. The browser refused it because of the policy. Without the policy it would load, which breaks BUILD-6. The
  production site and the preview of this branch were not looked at. The switch is in the Cloudflare account, not in the
  repository. Check afterwards that a deployed page no longer asks for the script.
- The articles of dictionaries do not depend on the policy: their markup is parsed into an inert document, and
  `ArticleBlocks.svelte` shows its text only. The end-to-end test of an HTML article no longer proves that nothing is
  loaded for it; the unit tests in `src/ui/shared/articles/` are what is left.
- The guard now intercepts `sw.js` alone. A test that needs another script changed adds its own route, as before.

## Checks

| Check | Result |
| --- | --- |
| Prettier and ESLint on the changed files | clean |
| Type checks of the app, the scripts and the end-to-end tests | clean |
| Vitest: changed tests of `tests/tooling`, tests of the articles and of `video-element-engine` | passed |
| `vite build` | passed; `_headers` holds only `Cache-Control` and `Content-Type` |
| The whole end-to-end suite, since every test runs on `headers.json` and the guard | 278 passed, 23 skipped |

The end-to-end suite ran before two comments were corrected, in `e2e/unsupported.spec.ts` and
`e2e/fixtures/service-worker.ts`; only the format and the linter ran after that.

Seen to fail first: the test of `headers.json` with the rule still there, and the test of `update-guard.spec.ts` with the
reporter taken out.

Left out: the tests on Android, which need a device or an emulator, and the remaining unit tests and the WebKit project,
whose inputs did not change.

## Suggested skills for the review

`code-review`, `playwright-best-practices`
