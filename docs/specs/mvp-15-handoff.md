# Handoff: ticket 15, production deploy, Android smoke suite, release checklist, benchmarks

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `2cba2e6`
- Specification: `docs/specs/mvp.md`, `mvp-part-2.md` and `mvp-part-3.md` (normative)
- Ticket: `.scratch/mvp-impl/issues/15-production-deploy-android-smoke-release-benchmarks.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md` to `mvp-14-handoff.md`

## Where things are

| Part | Files |
| --- | --- |
| CI: gate, Android suite, preview, production (QA-8, BUILD-22) | `.github/workflows/ci.yml` |
| CI of the benchmarks (QA-19) | `.github/workflows/benchmarks.yml` |
| Android emulator of both workflows | `.github/actions/android-emulator/action.yml` |
| How the host serves the build (BUILD-3) | `wrangler.jsonc` |
| The deploy | `scripts/deploy.ts` |
| Comparison of a published site with `dist/` and `headers.json` | `scripts/check-origin.ts` |
| What both commands share | `scripts/cli.ts` |
| Android smoke suite (QA-15) | `playwright.android.config.ts`, `e2e/android/`, `scripts/android-device.ts`, `scripts/preview-server.ts` |
| Benchmark data (QA-19, QA-21) | `scripts/benchmark-data.ts`, `scripts/benchmark/{words,articles,hunspell,srt,samples,manifest}.ts` |
| Benchmark page | `benchmarks/`, `vite.benchmarks.config.ts` |
| Benchmark run, budgets, report | `benchmarks/settings.json`, `scripts/benchmark-run.ts`, `scripts/benchmark/{browser,run-within,settings,metrics,report,measurements}.ts` |
| Release checklist (QA-16) and the setup of the host | `docs/release-checklist.md` |

## What the user decided

- **Host:** Cloudflare Workers, static assets. GitHub Pages was looked at first: it sets no response headers of one's own
  (BUILD-3 to BUILD-5), has no branch previews (BUILD-22), and needs a public repository or a paid plan.
- **`wrangler` 4.177.0** is the only new dependency.
- **`pnpm-workspace.yaml`** denies the install scripts of `esbuild` and `workerd`, which came with it. Without a decision
  `pnpm install` fails; the deploy works without the scripts.
- **The Android scenarios** were run once in desktop Chrome, from a temporary copy that is deleted.

## Decisions made on the way

Deploy:

- **Every environment variable of the project** has the prefix `QUINOA_`, by the user's decision. This also renamed
  `BUILD_VERSION` of ticket 13 to `QUINOA_BUILD_VERSION`. `scripts/deploy.ts` hands wrangler the keys under wrangler's own
  names. Variables that GitHub sets (`CI`, `GITHUB_*`) keep theirs.
- **The domain and the keys** are GitHub Actions secrets (`QUINOA_DOMAIN`, `QUINOA_CLOUDFLARE_API_TOKEN`,
  `QUINOA_CLOUDFLARE_ACCOUNT_ID`). Without them the jobs `preview` and `production` fail and name the missing ones.
- **Previews** use `wrangler preview`, which the host's documentation recommends for branches over version URLs. Its
  status is open beta.
- **A preview does not wait for the Android suite,** as it is also there to look at what fails on a device. Production
  waits for `gate` and `android`.
- **Runs of one branch follow each other,** so that an older commit is never published after a newer one. A newer push
  cancels the run of another branch, never that of `main`.
- **`check-origin`** requests every file, compares bytes and headers, demands a 404 for a missing asset, and tries again
  until the time is up. It names itself in the User-Agent, as the host refuses some unknown clients on `workers.dev`.
- **Only `workers.dev` and `pages.dev`** are refused as provider domains. An apex name is refused
  too, since the review. An apex name under a suffix of two labels, such as `example.co.uk`, still passes: telling it apart
  takes the public suffix list.

Android suite:

- **A real device is refused** unless `QUINOA_ANDROID_SERIAL` names it: every start of Chrome deletes what it has stored.
- **The build is that of the gate,** from the artifact `dist`. The device reaches it through `adb reverse`, so its origin
  is a secure context.
- **`hasTouch`** is on because Playwright refuses `tap()` without it. It also makes the primary pointer coarse on any
  device, so the test of the UI choice turns it off. **`isMobile`** emulates nothing: the shared fixtures read it.

Benchmarks:

- **The page** measures the code of `core` and `platform` without the UI, under the policy of the app. A dependency rule
  keeps the UI out.
- **The report** splits the import into articles and form expansion at the share of bytes read.
- **Over budget** gives a warning and exit code 0. A wrong result, an error of the page and the time limit fail the job,
  but no job needs it.
- **On Linux** the browser has a profile on the disk: in a private context the import was half as slow again.
- **At most 200,000 entries:** the gzip packer of the test data writes about 67 MB at most.

## Risks and what to check

- **The runner's disk is tight.** The emulator demands 7.2 GB for the data of the API 36 image, whatever size is
  configured, and the first CI run had 5.7 GB left. The Android jobs now delete the runner's NDKs first. A larger image of
  the runner can bring the failure back; the log then says `Not enough space to create userdata partition`.
- **The smoke suite passes only with hardware acceleration.** In an emulator without it, Chrome 133 crashed while it
  started. The CI runner has it.
- **The budgets** rest on two CI runs for Linux and one for Android. The runners differ: the SRT took 18 ms in one run and
  37 ms in the other.
- **Nothing was deployed to a real account.** A stand-in for the host's API accepted both commands. Open: the permissions
  that the token needs (the checklist takes the host's template), a branch name with a `/`, the time until the first
  certificate, and whether the host lets `check-origin` through.
- **An existing DNS record or Worker on `QUINOA_DOMAIN`** is taken over without a question, as `wrangler` runs without a
  terminal in CI. The checklist warns of it.
- **`benchmarks/` and `scripts/benchmark-run.ts`** have no unit tests, except `benchmarks/storage.ts`; metrics, settings,
  report and time limit do.
- **The checklist** was not walked through on a phone. In emulation a long press selected no text (ticket 12).
- **`pnpm-lock.yaml`:** only additions, and `esbuild` as an optional peer of `vite`. No version changed.

**Tests not seen failing first,** or shown to fail only by a temporary mutation:

- The four scenarios of `e2e/android/smoke.spec.ts`.
- `deploy.test.ts`: the summary of production, and `wrangler-config.test.ts` (mutation).
- `check-origin.test.ts`: the User-Agent (mutation).

## Checks

The shared Playwright and TypeScript configurations, `package.json` and the lock file changed, so the whole `pnpm gate` ran
once on the final code:

| Check | Result |
| --- | --- |
| Prettier, ESLint, dependency-cruiser (793 modules) | clean |
| Type checks: core, worker, app (830 files), scripts, e2e | clean |
| Vitest, all projects but `platform-webkit`, with coverage | 3975 passed, the thresholds hold |
| Vitest, project `platform-webkit` | 297 passed |
| Production build | passes, 21 files in the precache |
| Playwright, all projects | 269 passed, 22 skipped |

The skipped scenarios belong to the other UI or device. This section was written after the gate; no check reads this file.

Beside the gate:

- **Android smoke suite** in CI (commit `f0417d9`): 4 of 4 in Chrome 133 on the API 36 emulator.
- **Benchmarks** in CI, 100,000 entries and 5,000 Cues: the import took 8.8 s and 11.9 s on Linux and 70.7 s on Android.
- **`scripts/deploy.ts`, both targets,** against a stand-in for the host's API and without a network: wrangler finished
  both, and the check of the unreachable site ended with exit code 1.
- **The host's local server** (`wrangler dev`) redirects `/index.html` to `/`. The service worker still stores the page,
  and the app starts offline.
- **Job `preview`:** fails (commit `9a7e4ed`). The secrets of the host are set now, but its API answers the first request
  of `wrangler preview` with "No access to the specified resource". The likely cause, not confirmed: the Worker does not
  exist yet, and the token lacks the `Admin` role on Workers that creating one takes. Once a preview passes with that
  role, the token step of `docs/release-checklist.md` has to name it. Job `production` runs only on `main` and has never
  run.
- After the gate only `ci.yml`, the budgets and this file changed. The tests of the benchmark settings pass.

## Fixes after the review

- **The space factor of DICT-28** is 5 now, by the user's decision; the specification says so too. The benchmarks measure
  the storage of the import for the first time: at its peak it took 3.97 times the size of the files with 50,000 entries,
  4.03 with 100,000 and 4.07 with 200,000 (Chrome on Linux). It was not measured on Android. The benchmarks warn when an
  import takes more than the factor.
- **The benchmarks** run in a workflow of their own, so that no run of `main` waits for them. They no longer wait for the
  gate either.
- **What to check in CI:** the shared action of the emulator, the new workflow, and the test of the UI choice, which now
  passes only if the emulator itself reports a coarse pointer. None of them could run outside CI.

Every step of `pnpm gate` ran on the final code but `gate:hunspell-tests`, as none of its inputs changed. All passed:
Vitest 3998 tests with the coverage thresholds, `platform-webkit` 297, Playwright 269 with 22 skipped. This section was
written after them; of these steps only the format check reads this file, and it ran again.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `debugging`, `tdd`, `playwright-best-practices`, `vitest`, `vite`,
`pnpm`.

## Review
- Branch: `feat/mvp`
- Fixed point: `2cba2e6`
- Reviewed commit: `882f223`
- Fix decision: Fix all confirmed findings
- Fix commits: `f6399fa`
