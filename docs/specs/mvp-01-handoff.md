# Handoff: ticket 01, project skeleton, quality gate, CI and start checks

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `0ef4f28`
- Specification: `docs/specs/mvp.md` (normative)
- Ticket: `.scratch/mvp-impl/issues/01-project-skeleton-gate-ci-start-checks.md`

## Where things are

| Part | Files |
| --- | --- |
| Start policy: required APIs, UI choice | `src/core/` |
| API detection, Worker probe | `src/platform/` |
| Message catalog, UI shells | `src/ui/` |
| Composition root, unsupported-browser page | `src/app/`, `index.html` |
| Production headers | `headers.json`, `scripts/`, `vite.config.ts` |
| Proof that violations fail the gate | `tests/tooling/` |
| End-to-end tests | `e2e/`, `playwright.config.ts` |
| Gate and CI | `package.json` (`pnpm gate`), `.github/workflows/ci.yml` |

## Problems found and what was decided

1. **dependency-cruiser does not see `import type` inside `.svelte` files.** It
   compiles them first, which erases the import. Decision of the user: an ESLint
   `no-restricted-imports` rule covers `src/ui/**/*.svelte`. The boundary is now
   described in two places, `.dependency-cruiser.js` and `eslint.config.js`.
2. **`svelte-check` fell back to `moduleResolution: node10`** and Vitest's
   browser declarations name Node types. `tsconfig.app.json` sets `bundler` and
   `skipLibCheck`; adding Node types would let page code use Node globals.
3. **Vitest writes the project name into its browser instance**, so projects that
   share one settings object fail at startup. `vitest.config.ts` builds a new
   object per project.
4. **`vite preview` is not a plain static host.** It answers a missing file with
   `index.html`, sets its own `Cache-Control` and allows CORS. The headers plugin
   corrects each of these, so that the end-to-end tests see production headers.
5. **Chrome asks for `/favicon.ico`**, which made every start log a console
   error. `src/app/icon.svg` is an empty icon that prevents it. It was not in the
   plan. The CSP refuses a `data:` icon, hence a file. Ticket 13 replaces it.
6. **Chrome does not report a Worker's CSP violation to Playwright.** The guard
   fixture appends a reporter to every script it serves, see the risks below.
7. **An outer `timeout` that kills Playwright leaves its preview server
   running**, and Vite then refuses to start another one for the project.

## Decisions made on the way

- `headers.json` is the one header file; the build writes `dist/_headers` from it
  (format of Cloudflare Pages and Netlify). The CSP applies to `/*`. The test
  server is `vite preview` with the headers plugin, not a hand-written server.
- The unsupported-browser page is static HTML in `index.html`, with `{{key}}`
  tokens filled from the catalog at build time. A failed start check shows it at
  once; without a running script the stylesheet shows it after 3 s.
- QA-4 is settled: a scratch probe ran sqlite-wasm with `opfs-sahpool` in a
  Worker in Vitest Browser Mode, without COOP and COEP. The `platform` tests stay
  in Vitest. In that probe `optimizeDeps.exclude` avoided reload warnings on a
  cold cache, which ticket 09 can use.
- QA-14: Playwright's mobile device emulation makes the primary pointer coarse;
  a test asserts it. No setting or stub is needed to choose the mobile UI.
- A failed download of a UI chunk is left as an uncaught error, pinned by a test.
  The screen stays blank then; showing the user an error is later work.
- `t()` takes no parameters until a message needs them (UI-7, ticket 02).

## Differences from the specification

No rule is contradicted. Additions to what QA-4 and QA-7 name: a fifth Vitest
project `tooling`, a `tsconfig.e2e.json`, and an ESLint rule for the layer
boundaries of `.svelte` files.

## Risks and what to check

- **CI has not run yet.** The first push shows whether the workflow passes, whether
  the 15-minute limit is enough, and whether the tests pass in branded Chrome,
  which local runs did not use (QA-5).
- **The `_headers` format was not checked against the hosts' documentation.** Open
  points: a wildcard inside a path (`/*.wasm`) and how a host merges the headers
  of two matching rules.
- **The start check waits for its Worker probe without a limit.** A Worker that
  neither answers nor fails leaves the app not started; the stylesheet then shows
  the unsupported-browser page after 3 s. A supported browser that needs longer
  than 3 s shows that page until the app starts.
- **Limits of the end-to-end guard** (`e2e/fixtures/guard.ts`):
  - scripts under test differ from production by the appended reporter;
  - a violation just before a Worker is terminated can be lost;
  - service workers are not covered, which ticket 13 must revisit;
  - console warnings do not fail a test;
  - `allow()` does not require the allowed problem to happen;
  - the planted `console.error` of a Worker was never seen failing on its own.
- **Tests that would not run or be type-checked:** a test under `src/app` belongs
  to no Vitest project, and a test under `src/platform/worker` to no TypeScript
  project.
- The ESLint boundary rule misses `import("...").T` type queries in `.svelte`.
- Warnings of ESLint and `svelte-check` do not fail the gate. There are none now.
- The `QUINOA_BROWSER_CHANNEL` expression stands in both `vitest.config.ts` and
  `playwright.config.ts`.
- The platform detector's answers for a missing API are tested only end to end.
- The 90% branch threshold of `core` was not shown to fail a run; the 100%
  function threshold was.
- The tests of `parseHeaderRules` were written as one batch, not one at a time.

## Checks

`pnpm gate` passed on the whole tree and again in a clean copy that held only the
files of the commit, after `pnpm install --frozen-lockfile`:

| Check | Result |
| --- | --- |
| Prettier, ESLint, dependency-cruiser | clean |
| Type checks: core, worker, app, scripts, e2e | clean |
| Vitest: core, platform, ui, tooling | 140 of 140 |
| `core` coverage | above the thresholds |
| Production build | passes |
| Playwright, desktop and mobile | 64 of 64 |

No check printed a warning. The ticket and this file changed after these runs;
no check reads them.

Left out:

- CI on GitHub, because nothing had been pushed;
- the Svelte autofixer, because its host was not reachable.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `playwright-best-practices`,
`vitest`.

## Review
- Branch: `feat/mvp`
- Fixed point: `0ef4f28`
- Reviewed commit: `9e45fdf`
- Fix decision: Fix confirmed except S6 and P5 (a shared mount helper for both UIs is not wanted; parameters of `t()` come with ticket 02)
- Fix commits: `bd86290`
