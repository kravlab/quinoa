# Handoff: ticket 14, several tabs, pool ownership and version updates

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `28e9b18`
- Specification: `docs/specs/mvp.md`, `mvp-part-2.md` and `mvp-part-3.md` (normative)
- Ticket: `.scratch/mvp-impl/issues/14-several-tabs-pool-ownership-updates.md`
- New ticket: `.scratch/mvp-impl/issues/17-dictionary-lists-in-step-between-tabs.md` (`needs-triage`)
- Earlier handoffs: `docs/specs/mvp-01-handoff.md` to `mvp-13-handoff.md`

## Where things are

| Part | Files |
| --- | --- |
| Which tab owns the pool, and the calls of the others (DICT-2) | `src/platform/worker/pool-election.ts`, `pool-owner.ts`, `owner-proxy.ts`, `other-tabs.ts`, `pool-tabs.ts`, `tab-life.ts` |
| One import at a time over all tabs | `src/core/dictionaries/import-turns.ts` |
| A new owner after a loss, repeated calls (DICT-20) | `src/core/dictionaries/restarting-store.ts`, `store-openings.ts` |
| Every reload of the page (ERR-15, BUILD-13 to BUILD-15) | `src/core/reloading.ts` |
| What a tab remembers of its reloads | `src/core/reload-memory.ts`, `src/platform/session-reload-memory.ts` |
| New versions (BUILD-10 to BUILD-13) | `src/core/app-updates.ts`, `new-version.ts`, `src/platform/service-worker-updates.ts` |
| Missing files of the app (BUILD-15) | `src/platform/missing-files.ts`, `public/missing-entry.js`, `index.html` |
| `versionchange`, `blocked`, `VersionError` (BUILD-14 to BUILD-16) | `src/platform/indexed-db-storage.ts`, `src/core/app-storage.ts`, `saving.ts` |
| Contract suites | `src/core/app-updates.contract.ts`, `app-storage-versions.contract.ts`, `reload-memory.contract.ts`, `dictionaries/dictionary-store-tabs*.contract.ts` |
| End to end, two tabs (QA-18) | `e2e/several-tabs.spec.ts`, `several-tabs-state.spec.ts` |
| End to end, the update (QA-12) | `e2e/update.spec.ts`, `update-recovery.spec.ts`, `update-missing-files.spec.ts`, `new-version.setup.ts`, `e2e/fixtures/update-server.ts`, `update-steps.ts`, `new-version.ts` |
| The migration that only build B has | `scripts/vite-empty-migration-plugin.ts` |

## What the user decided

Where a rule is named, the specification says so now (`git diff 28e9b18 -- docs/specs`).

- **Reload loop (BUILD-15):** a tab reloads once for each cause. When the cause comes back, it goes on without saving
  (STORE-16) or reports "unexpected error" (ERR-14). A successful start allows a reload again.
- **An import when its owner tab closes** starts again from the beginning on the new owner, once and without a message
  (DICT-20). A tab that closes cancels the import that another tab's Worker carries out for it (DICT-2).
- **A dictionary that another tab has removed or replaced** shows "Dictionary could not be read" with Retry; its row is
  not marked as damaged (POP-13). The lists do not follow each other: that is ticket 17.
- **`BroadcastChannel`** is part of the start check (ERR-19).
- **A test-only migration:** build B gets one empty migration from a Vite plugin of its own. `src/core/schema.ts` and the
  normal build have none.
- **An entry script that is gone (BUILD-15):** found while testing. A tab that opened during a takeover got the old
  `index.html` and no script, and by the code would have shown "Browser not supported". `public/missing-entry.js` reloads
  it once.
- **An old page that starts after the takeover (BUILD-13):** see the next section.

## The tab that stayed on the old version

The test of newer data in `update-recovery.spec.ts` failed in 1 to 3 % of its repeats under load, also with Playwright's
interception off.

- **Cause:** the old service worker gave the page just before the new one took over. The app of the old version started
  under the new service worker, so `controllerchange` had come before its listener. The tab had used up its reload for
  newer data, and its chunks still came from a cache. It stayed old and saved nothing.
- **Fix:** at its start the app looks for its own entry script in the caches. When a service worker controls the page
  and the caches hold an `index.html` but not that script, the page is of a replaced version and reloads once
  (`startedReplaced`, cause `replaced-version`). While the service worker is `activating` it waits, as the old files are
  deleted only then.
- **A first fix was taken out again:** reloading once more when the takeover came after the reload did not help.
- **Evidence:** the original test passed 120 of 120 repeats with 4 workers. A new end-to-end test makes the page start
  late on purpose; it fails with the check switched off.
- **Not explained:** why a takeover sometimes takes longer than the 3 s that a reload waits for it. An unfinished request
  that keeps the old service worker busy is one way that was shown.

## Decisions made on the way

- **`onCrash` of `DictionaryStore`** is also told of the loss of the owner, with the reason "owner-lost".
- **"missing"** is a new reason of `LookupFailure`, logged as `dict.not-readable` without a Notice.
- **Any Reload button** lets a waiting version take over. A reload waits at most 1 s for the last write and 3 s for the
  takeover.
- **`public/missing-entry.js`** repeats the key and the cause of `session-reload-memory.ts`, as it can import nothing.
- **Build B** is made by the Playwright project `new-version` into `test-results/build-b`. The project `update` depends on
  it and runs on desktop only: what differs on mobile is the look of the Notice, which component tests cover.

## Risks and what to check

Updates:

- **Reload loop seen only under a mutation:** with build A changed so that the Notice hides, and with Playwright's
  interception on, tabs reloaded without end. It did not happen without interception, nor with the real code. The
  mechanism was not found.
- **A lazily loaded chunk that stays missing** reloads the page again at each user action after a successful start.
- **`versionchange` reloads every time,** without the once-only rule.
- **During a plain Reload** a `versionchange` closes the storage as soon as the save has ended, at most 1 s after the
  reload began (BUILD-14).
- **A rejected `activate()`** is logged as `app.unexpected-error` without a Notice; the page still reloads.
- **The silent reload for newer data** still logs `store.settings-not-saved`.
- **`missing-entry.js`** has no `no-cache` header: BUILD-5 names only the HTML, the service worker and the manifest. If
  the entry script stays missing after the reload, the static page of ERR-13 still appears after 10 s.
- **The check for a replaced version** relies on the precache: `index.html` and the entry script must stay in it.

Dictionaries in several tabs:

- **A crash of the shared owner** is logged in every tab. The lookups of an innocent tab can fail when another tab's
  repeated lookup crashes the owner again.
- **A second loss of the owner during an import** is shown as an unexpected error, like a crash.
- **An import whose "done" got lost with the owner:** a third tab that becomes the owner first can list it for a moment.
  If the importing tab closes before it opens the pool again, the dictionary stays, complete.
- **One dictionary imported by two tabs:** the later import deletes the file of the other tab. When that fails, or the
  page closes before it, the next start may keep the older file instead of the newer one (DICT-31).

Notices:

- **`notices.update`** replaces the Notice, so a warning that hides by itself would get its 6 s again. No caller does so.
- **The Notice "New version available"** is not removed when nothing waits any more.

Tests:

- **The end-to-end import test** relies on an import that takes some seconds, and fails when it ends before its owner is
  closed.
- **One pool test** holds files for 500 ms on purpose. The contract test "ends an import, of which nothing is left once it
  is opened again" relies on a size of 8 MB.
- **Allowed console errors** in `update-recovery.spec.ts` are those of a page that is about to go.
- **`TracksHarness`** gives `createSaving` an empty object as `reloading`: a test that needs it would fail there.

**Tests not seen failing first,** or shown to fail only by a temporary mutation:

- The tests of `update.spec.ts`, `update-recovery.spec.ts` and `update-missing-files.spec.ts`, except the two of the
  missing entry script.
- `tests/tooling/empty-migration-plugin.test.ts`: its four tests were written together and failed only on the missing
  module.
- `service-worker-updates.test.ts`: the page that starts during a takeover. The two pages of no version in the cache and
  "takes no page of the version in use for a replaced one" failed only on the changed signature.

## Checks

The new script in `index.html` and the shared fakes reach most suites, so every step of `pnpm gate` but one ran, one by
one, on the final code:

| Check | Result |
| --- | --- |
| Prettier, ESLint, dependency-cruiser | clean |
| Type checks: core, worker, app (821 files), scripts, e2e | clean |
| Vitest, all projects but `platform-webkit`, with coverage | 3817 passed, the thresholds hold |
| Vitest, project `platform-webkit` | 297 passed |
| Production build | passes, 21 files in the precache |
| Playwright, all projects | 269 passed, 22 skipped |

The skipped scenarios belong to the other UI or device. Left out: `gate:hunspell-tests`, as none of its inputs changed.
This file and the status of the ticket were written after these checks. None of them reads either file.

The first run with coverage failed: three functions of `src/core` were never called. One was a `catch` that the contract
of `DictionaryStore` makes unreachable (`store-openings.ts`), two were stubs of `TracksHarness`. All three are gone.

## The CI run

The CI run for `005906a` was cancelled at the limit of 15 minutes. No step had failed: everything before Playwright
passed, and 240 of its 291 tests had run without a failure.

- **Root cause:** the run before took 13 minutes, this ticket added tests (Vitest from 3611 to 3817, Playwright from 270
  to 291), and Playwright uses one worker in CI.
- **Fix:** `timeout-minutes` in `.github/workflows/ci.yml` is 25 now, as the user decided. Two jobs side by side would be
  faster, but CI would no longer run the one command `pnpm gate`.
- **What to check:** that the run of the commit with this section is green.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `debugging`, `tdd`, `playwright-best-practices`, `vitest`, `vite`.

## Review
- Branch: `feat/mvp`
- Fixed point: `28e9b18`
- Reviewed commit: `98a0291`
- Fix decision: Fix all confirmed findings
- Fix commits: `645339a`

## Review
- Branch: `feat/mvp`
- Fixed point: `28e9b18`
- Reviewed commit: `0e30b6a`
- Fix decision: Fix all confirmed findings
- Fix commits: `4c816c3`
