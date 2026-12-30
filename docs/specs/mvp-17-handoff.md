# Handoff: ticket 17, dictionary lists that stay in step between tabs

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `def4b51`
- Specification: `docs/specs/mvp.md`, `mvp-part-2.md` and `mvp-part-3.md` (normative), ADR 0003
- Ticket: `.scratch/mvp-impl/issues/17-dictionary-lists-in-step-between-tabs.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md` to `mvp-16-handoff.md`

## Where things are

Paths without a folder are in `src/core/dictionaries/`.

| Part | Files |
| --- | --- |
| The Dictionary list as a record, changed in one transaction (STORE-21, STORE-22) | `src/core/records.ts`, `schema.ts`, `app-storage.ts`, `src/platform/indexed-db-storage.ts`, `saved-dictionary-list.ts`, `dictionary-entries.ts` |
| The question to the pool which dictionaries it has (`list`) | `dictionary-store.ts`, `restarting-store.ts`, `src/platform/dictionary-store.ts`, `src/platform/worker/` |
| The seam between tabs (ARCH-25) | `src/core/other-tabs.ts`, `src/platform/broadcast-other-tabs.ts`, `src/platform/worker/tab-life.ts` |
| The rows, from the pool and the entries | `resolve-list.ts`, `pool-contents.ts`, `shown-list.ts`, `listed-dictionaries.ts` |
| Reading again, messages, imports of other tabs (STORE-23, DICT-33) | `list-reading.ts`, `tab-exchange.ts`, `dictionary-imports.ts`, `import-queue.ts` |
| Damage marks (DICT-20) | `damage-marks.ts` |
| A lookup in a dictionary that has just gone | `find-again.ts` |
| The Tabs of an open pop-up (POP-26, POP-27) | `src/core/translation/arrange-tabs.ts`, `pop-up-tabs.ts` |
| Becoming visible | `src/platform/page-visibility.ts`, `src/app/main.ts` |
| Whole-app tests with two tabs | `src/core/app.dictionary-list-*.test.ts`, `app.pop-up-other-tab.test.ts`, `testing/open-tabs.ts` |
| Contract suites (QA-2) | `src/core/other-tabs.contract.ts`, `app-storage-updates.contract.ts`, `dictionary-store-list.contract.ts` |
| End to end (QA-18) | `e2e/several-tabs-dictionaries.spec.ts` |

## What the user decided

- **A change can be lost (STORE-10, ADR 0003).** `update` reads before it writes, so a change of the list is lost when
  the page is left before the read is answered. Measured on the build: about 14 ms from the click to the stored
  change, 2 of 8 lost when Playwright left the page at once, 0 of 120 with a reload from inside the page. Not measured
  on slow phones. A test that leaves the page waits for the stored change first.
- **The guard intercepts no scripts in the update tests.** See the next section.
- **A duplicate after a failed write is fixed.** The entry of a dictionary was not saved, the dictionary was imported
  again, and its older file was still there: other tabs and every later start listed both. Now every listed dictionary
  without an entry gets one. Found through the coverage, when the last uncalled function had no passing test.
- **Beyond the specification, approved with the plan:**
  - After Cancel in another tab the row goes only when the import has really ended.
  - A Tab that stayed with its article takes over a dictionary that is enabled again or imported anew. POP-26 says so
    now.
  - From the review: a Tab that stayed also stays when its own tab changes the list. The ticket says that what a tab
    does to its own open pop-up stays as in ticket 10; POP-27 now has the exception.
  - Damage is logged once per visit in each tab. A failed reading of the list only goes to the log.
- **The test-only migration** in `scripts/vite-empty-migration-plugin.ts` names the third kind of record. The schema
  stays at version 1, so a database of an earlier development build has to be deleted by hand.

## The update tests that reloaded without end

Four tests of `update.spec.ts` and `update-recovery.spec.ts` failed on this code every time and passed on `def4b51`.

- **What happens:** `guard.ts` intercepts every script. After the takeover Chrome installs the unchanged `sw.js` (the
  server answers 304) as a new version at each load, it takes over at once, and every takeover reloads the tabs. This
  is probably the loop that `mvp-14-handoff.md` lists as seen only under a mutation.
- **Evidence:** without interception the tests of the update passed 40 of 40 on this code. Leaving only `sw.js` out of
  the interception did not help.
- **Fix, as changed by the review:** the server of these tests, `e2e/fixtures/update-server.ts`, sends copies of both
  builds that have the reporter of the guard in every script already. The browser gets each script untouched, and the
  guard still hears of the Workers and the service worker, as QA-10 wants (`e2e/update-guard.spec.ts`). The option
  `interceptsScripts` of `e2e/fixtures/test.ts` is off for this server.
- **Not found:** why Chrome does so, and which part of this ticket made it happen every time. Switching off the seam
  between tabs or the visibility listener changed nothing.
- **Another failure under heavy load,** too few reloads instead of too many, was seen while the review was fixed. Its
  cause is not known: ticket 20.

## Risks and what to check

Behaviour:

- A new order in one tab overwrites one made in another at the same time.
- An entry without a dictionary can remain after rare races. It gives no row (STORE-21).
- Damage that *another* tab finds in a new dictionary while its older file cannot be deleted is lost when the
  replacement ends. The next lookup finds it again. When the older file can never be deleted, a later visit does the
  same. From reading the code.
- A tab that opens between the closing of the importing page and the end of its import never hears of that import, and
  can miss the dictionary until its next reading. From reading the code.
- When the deletion of a dictionary fails after the pool has forgotten its name, the place in the pool stays unusable
  until the Worker starts again, though `reserve()` counts it as free. The row, which comes back, goes at the next
  reading, as the file is gone. From reading the code.
- "missing" is retried once per search, not once per whole lookup.
- `list` before `open` is not rejected in the tab that owns the pool.
- Without a Web Lock of its own a tab sends nothing to the others.
- `isSameDictionary` takes a dictionary of an unknown format to be the same only as itself.

Without a test:

- A write that fails while another change is made.
- A damaged dictionary replaced through "Pick files again" while its older file exists: another tab may list both.
- The wiring of `pageVisible` in `main.ts` end to end. A one-off check passed.

Existing tests that changed beyond what the ticket names:

- `app.dictionary-damaged.test.ts`, "keeps the mark until a replacement has succeeded": the third tab is checked
  before the second import (STORE-23).
- `app.dictionary-replace.test.ts`: its stand-in for the store answers with `otherImports`.

**Tests not seen failing first,** or shown to fail only by a temporary mutation:

- Several tests of steps 3 and 4, which were written in batches.
- "gets no entry beside that of the stored one…" in `app.dictionary-replace-later.test.ts`: no failure on record.
- "is a Tab with a lookup for a dictionary that it imports or enables": failed only under a mutation not aimed at it.
- The end-to-end tests: seen failing only at their first assertion across two pages.
- `untilAborted` in `find-again.ts`: no mutation.

Duplication left alone: `testing/panic-dictionaries.ts` resembles local helpers in `app.dictionary-lookups.test.ts`
and `app.dictionary-tabs.test.ts`.

Slow tests: three of the new end-to-end tests take 9 to 12 s on `mobile`, with a limit of 30 s.

## Checks

All on the code of `e649626`. This file and the status of the ticket were written after them; no check reads either.

| Check | Input that changed | Result |
| --- | --- | --- |
| Prettier, ESLint on the changed files, dependency-cruiser | the changed files | clean |
| Type checks: core, worker, app, scripts, e2e | code in all of them | clean |
| Vitest: `core`, `platform`, `platform-pool`, `ui`, with coverage | `src/core`, `src/platform` | 3848 passed, the thresholds hold |
| Vitest `tooling`: `empty-migration-plugin`, `eslint`, `test-placement` | the plugin, the files of `src` | 42 passed, before the last edits |
| Production build | `src` | passes, 21 files in the precache |
| Playwright, all projects | the build, `e2e` | 277 passed, 22 skipped |

- **Two timeouts:** the run of Vitest before the last one failed at two tests of too many Hunspell forms, which took
  7.5 s instead of 5 s: "are more than 100 for each entry, not 100" and "are all missing when they are too many".
  Alone they take about 1 s, and the repeated run passed. This ticket does not change what they test, but they can
  fail again on a loaded machine.
- **Repeats:** the tests of the update 5 times, and the end-to-end test that lost its change 24 times, without a
  failure.

Left out:

- `platform-webkit` and `gate:hunspell-tests`: none of their inputs changed.
- The other tests of `tooling`: they read none of the changed files.
- The Android smoke suite: no device here. It uses `e2e/fixtures/dictionaries.ts` and the build, which both changed,
  so look at its run in CI.

After the fixes of the review, on their final code. This file, the specification and ticket 20 were written beside them;
no check reads any of the three.

| Check | Input that changed | Result |
| --- | --- | --- |
| Prettier, ESLint on the changed files, dependency-cruiser | the changed files | clean |
| Type checks: core, worker, app, scripts, e2e | code in all of them | clean |
| Vitest: `core`, `platform`, `platform-pool`, `ui`, with coverage | `src/core`, `src/platform` | 3877 passed, the thresholds hold |
| Vitest `tooling`: `empty-migration-plugin`, `eslint`, `test-placement` | the files of `src` | 42 passed |
| Production build | `src` | passes, 21 files in the precache |
| Playwright, all projects | the build, `e2e` | 278 passed, 22 skipped |

- **Node:** they ran on Node 22, not on the version of `.node-version`. The run in CI uses that one.
- **Repeats of the tests of the update:** 5 times each with 1 and with 2 workers, without a failure. With 8 workers see
  ticket 20.
- **Left out:** the same as above, for the same reasons.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `debugging`, `tdd`, `playwright-best-practices`, `vitest`.

## Review
- Branch: `feat/mvp`
- Fixed point: `def4b51`
- Reviewed commit: `e649626`
- Fix decision: Fix all confirmed findings
- Fix commits: `9f7baf4`
