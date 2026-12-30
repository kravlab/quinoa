# Handoff: ticket 20, the tab whose reload is lost during a takeover

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `a7eadab`
- Specification: `docs/specs/mvp-part-3.md`, BUILD-13 (normative), changed by one sentence; ERR-15 and BUILD-15 did not
  change
- Ticket: `.scratch/mvp-impl/issues/20-third-tab-stays-on-first-load.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md` to `mvp-19-handoff.md`; ticket 14 made the updates, ticket 17 has the
  first sight of this failure

## Where things are

| Part | File |
| --- | --- |
| What a takeover does to a page (`Reloading.takenOver`) | `src/core/reloading.ts`, `src/core/new-version.ts` |
| The reload of the page, which gives up the one before | `src/platform/page-reload.ts`, wired in `src/app/main.ts` |
| Unit tests | `src/core/app.new-version.test.ts`, `src/platform/page-reload.test.ts` |
| End to end, a takeover in the middle of a reload | `e2e/update-recovery.spec.ts` (the last test) |
| What that test needs: a slow old service worker, and one that is followed and stopped | `e2e/fixtures/update-server.ts` (`slowDownRestarts`), `e2e/fixtures/service-worker.ts` (`followActiveWorker`) |

## The cause

Each step was seen in runs with logs of the service workers, the page and its requests.

1. The third tab stays at one load, because its `location.reload()` never gets an answer.
2. The old service worker was replaced while it answered that request, and the answer was lost.
3. The takeover came just then because it was late. Requests of the page for files of the app, right after
   `SKIP_WAITING`, made Chrome start the old service worker again while it stopped. The new version then waited until the
   next navigation, which was the reload of the tab after its 3 s. Asking again with `SKIP_WAITING` did not help.
4. The page heard of the takeover, but `Reloading` took the reload that had begun for done and ignored it.
5. A plain second `location.reload()` does not free the tab either. Chrome ignores it as long as the first one is under
   way, unless the user has just done something in the page. After `stop()` it works. This is probably why the "first
   fix" of `mvp-14-handoff.md` did not help.

**The ticket supposes more than was found.** The answer was lost only with a debugger at the service worker, which
Playwright always attaches. In a small page without Playwright the takeover was late 19 times and no reload was lost: 14
times in Chrome alone, 5 times with a debugger port or a debugger at the pages only. With a debugger at the service
worker 6 of 6 reloads did not come back, and 4 of 5 under Playwright. So it was not shown that a user can be left with
such a tab. Why Chrome differs there is not known; its source could not be read in this session.

## What the user decided

- The app is fixed, not only the test, with the plan of this session: a takeover after the reload has begun reloads the
  page once more, after `stop()`.
- Offered and not chosen: the same without the end-to-end test, and no change of the app.
- The expectation at the end of "waits 3 s at most for a takeover…" changed from one reload to two, as the behaviour
  itself did.

## Deviations and decisions made on the way

- **Two fixtures of the end-to-end tests changed** beside the files that the plan names: `update-server.ts` and
  `service-worker.ts`.
- **`stop()` is in `platform`,** so that `core` only asks for a reload again.
- **`slowDownRestarts` changes the script of the old service worker,** as no other way made the takeover late every time.
  A page that kept asking for files did so in 60 to 90 % of the runs.
- **The new test stops the old service worker itself** at the request of the reload. Without that the
  test failed in 3 of 24 runs. In the one run of this kind that was looked at, the old one had answered first: the tab got
  the old page, and came to the new version by `missing-entry.js`.
- **The new test clicks Reload by a script,** as every call of Playwright into a page counts as an action of the user, and
  a plain second reload would do then.

## Risks and what to check

- **One reload more:** a tab whose first reload is slow but not lost now reloads again at the takeover. It cannot go on
  without end, as each page does so only when a version takes over.
- **`stop()`** also ends what else the page still loads. It is called only when the page has been told to reload already.
- **The original test polls for exactly two loads.** When the old service worker answers in time, the tab loads three
  times (3 of 150 runs before the fix). The poll has always met the second one so far, but it does not have to.
- **The new test relies on the debugger:** if Chrome stops losing the answer, it still passes, but no longer shows the
  defect.
- **The takeover is still late at times,** so a tab can wait the whole 3 s of ERR-15. The ticket leaves the limit alone.

## Checks

| Check | Input that changed | Result |
| --- | --- | --- |
| Prettier and ESLint on the changed code, dependency-cruiser | the changed files | clean |
| Type checks: core, app, e2e | code in all of them | clean |
| Vitest: `core`, `platform`, `platform-pool`, `ui`, with coverage | `src/core`, `src/platform` | 3879 passed, the thresholds hold |
| Vitest `tooling`: `eslint`, `test-placement`, `empty-migration-plugin` | the files of `src` | 42 passed |
| Production build | `src` | passes |
| Playwright, all projects | the build, `e2e` | 279 passed, 22 skipped |

- **The original test under load:** 450 of 450 passed with 8 workers on the fixed build.
- **All tests of the update under load:** 10 repeats each with 8 workers, 100 of 100 passed.
- **The new end-to-end test before and after:** it failed in 5 of 5 runs on the build without the fix and in 5 of 5 with
  a second reload but no `stop()`, each time at the count of loads. With the fix it passed in 12 of 12.
- **The original test was not seen failing in this session:** 150 of 150 passed before the fix. A copy of it that asks for
  files of the app right after `SKIP_WAITING` stayed at one load in 30 of 48 runs, in the order of events of the ticket.
- **Unit tests:** the changed one and that of the repeated reload were seen failing first. "reloads the page and gives up
  nothing that it still loads" passed from the start.
- **The first run of Vitest** failed at the Hunspell suite, whose files were not there. The user allowed the download with
  `gate:hunspell-tests`, and the runs above came after it.
- **Run without need:** the type check of the Workers and the `tooling` tests `eslint` and `empty-migration-plugin`. They
  read no changed file.

Left out: `platform-webkit`, the type check of the scripts and the other tests of `tooling`, as none of their inputs
changed, and the Android smoke suite, for which there is no device here. This file and the ticket were written beside or
after these checks, none of which reads them.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `debugging`, `tdd`, `playwright-best-practices`, `vitest`.

## Review
- Branch: `feat/mvp`
- Fixed point: `a7eadab`
- Reviewed commit: `e07a302`
- Fix decision: Fix all confirmed findings
- Fix commits: `d345c7a`, `d7a05a9`
