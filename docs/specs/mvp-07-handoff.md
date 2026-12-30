# Handoff: ticket 07, Video state and App settings

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `3909edd`, the last commit of ticket 08. The work started from `d5784d1`;
  see "Joined with ticket 08"
- Specification: `docs/specs/mvp.md`, `mvp-part-2.md` and `mvp-part-3.md` (normative)
- Ticket: `.scratch/mvp-impl/issues/07-video-state-and-app-settings.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md` to `mvp-06-handoff.md`, and
  `mvp-08-handoff.md`, whose ticket was implemented at the same time

## Where things are

| Part | Files |
| --- | --- |
| Seams `Clock`, `IdGenerator`, `Hasher` (ARCH-19) | `src/core/clock.ts`, `id-generator.ts`, `hasher.ts`, their contracts and fakes, `src/platform/system-clock.ts`, `random-id-generator.ts`, `subtle-hasher.ts` |
| Video fingerprint, rule v1 (OPEN-8, OPEN-11) | `src/core/video-fingerprint.ts` |
| Records, schema version, repositories (STORE-1 to STORE-5) | `src/core/records.ts`, `schema.ts`, `app-storage.ts` and its contracts, `testing/fake-app-storage.ts` |
| IndexedDB | `src/platform/indexed-db.ts`, `indexed-db-storage.ts` |
| Writes and their failures (STORE-15, STORE-16) | `src/core/saving.ts`, `reporter.ts`, `codes.ts`, `src/ui/shared/messages.ts` |
| App settings | `src/core/app-settings.ts`, `sound.ts`, `subtitles/font-size.ts` |
| Finding, moving and saving a Video state (OPEN-9 to OPEN-12, STORE-11) | `src/core/video-states.ts`, `session-saver.ts`, `until-aborted.ts` |
| Remembered tracks (STORE-4, STORE-7 to STORE-9) | `src/core/subtitles/stored-track.ts`, `track-state.ts`, `track-place.ts`, `session-tracks.ts` |
| Opening with a Video state | `src/core/open-engine.ts`, `player.ts`, `playback-session.ts`, `session.ts` |
| Saving when the page is left | `src/platform/page-hidden.ts`, `src/core/app.ts`, `src/app/main.ts` |
| End-to-end tests | `e2e/video-state.spec.ts` |

## Problems found and what was decided

The user approved each of these.

- **The position was lost on a reload during playback (STORE-11).** The end-to-end test
  found it. There were three causes. Each write first read the highest revision, and
  requests issued after a read are lost when the page goes. Without `commit()` a write
  was lost too. On a reload `visibilitychange` comes when the page is already being
  destroyed. Now the revisions come from a change log with its own `autoIncrement`
  store, a write issues all its requests and `commit()` at once, and the page also saves
  at `beforeunload`. STORE-11 names that event now. The reload test passed 6 of 10 times
  before the last of these changes and 10 of 10 after it.
- **A Video state that cannot be read** is treated as OPEN-12 says: the video opens from
  0 and nothing is written over the stored state. OPEN-12 names this case now.
- **App settings that cannot be read** are treated as STORE-16 says: the player works
  without saving. STORE-16 names this case now.
- **Migrations.** Only the mechanism was allowed: schema version 1, the creation of the
  stores, an empty list of migrations, and all records upgraded in one transaction.

## Decisions made on the way

Approved by the user with the plan:

- The new session appears only when the video is loaded and its Video state is found or
  found missing. Until then the old session keeps working.
- Reopening the same file in the same tab takes the state of the current session.
- The position is written as 0 while the engine reports `ended`. After a seek back from
  the end the new position is remembered.
- The speed is written at once, like the state of a track.
- When an SRT picked with the video replaces Track 1, the font size stays that of the
  remembered track (SUB-43); the correction and the offset are reset.
- The id of the subtitle format is stored next to the bytes (SUB-44).
- The primary key is the fingerprint and the UUID is a field. The change cursor is a
  local revision. An external change wins only with a later modification time.
- The "state not saved" Notice goes away after a write that succeeds (ERR-6).

Made during the implementation, not asked:

- "Reload" waits for its last write at most 1 s by `Clock`, then reloads anyway. ERR-15
  says so since the review.
- `open.state-unavailable` was not reported when there was no saving at all. The review
  found this against OPEN-12 and ERR-17; it is reported now, beside the Notice of
  STORE-16.
- A choice equal to what already applies is no change and is not written.
- A series of failed writes that begins with another reason and later meets a full
  storage shows only its first Notice (ERR-9).
- Moving a Video state to the current key is an ordinary save, so its modification time
  becomes that of the move. A move that failed is tried again by the next write.
- The texts of the four new Notices, in `src/ui/shared/messages.ts`.

## Differences from the specification

None known. The OPFS and dictionary parts (09, 10), the choice of the UI (13) and the
tests with several tabs (14) belong to later tickets.

## Risks and what to check

- **Whole records are written each time,** as STORE-12 demands. With large SRT files, up
  to 10 MiB each, that is every 5 s during playback.
- **Dragging the time slider** sends a seek for each `input` event, and each one writes
  the whole record. The volume slider writes the App settings in the same way.
- **Stop during playback writes twice,** for the pause and for the seek to 0.
- **A video that ended, then failed, then was retried** is stored with the position 0.
  This was checked in Chrome during the review with two of the fixtures.
- **A regular write that never settles** stops the 5 s writes until the next pause and
  play. Pause, seek, hiding and closing still write.
- **`beforeunload` does not come for every page that ends;** the hidden event stays as
  the other way.
- **An upgrade of the database waits** while another tab holds an older connection (14).
- **A database made by an unfinished build of this ticket** has the older layout under
  the same version 1. It has to be deleted, or writes fail. No release had it.
- **The hasher copies its input** before the digest.
- **Not proven end to end:** a real full storage, and the 5 s write, which is tested with
  the fake `Clock` only.
- **Older lines of the change log** that stayed after a failed clean-up: `changesAfter`
  passes over them, but no test forces that case.

**Tests not seen failing first.** Most tests were seen failing before the code, or with a
temporary change of one line that was put back afterwards. About 20 tests of the Video
state were added in batches, passed at once, and were proven by such changes later. The
component and end-to-end tests of this ticket were all proven that way. Not proven:

- "any other reason" of `toWriteError`, "finds nothing at first", and some contract tests
  that were seen failing only against the fake;
- "unmutes when it is a volume step up" and "unmutes when it is a chosen volume";
- the `encoding: null` case, the half with equal bytes of "not told by a load…", and the
  "nothing is told" halves of the track state tests;
- the cases in which `ignorePlatformFailure` throws again, and its `InvalidStateError`;
- that the reason of a move failing after `commit()` depends on `transaction.error`.

## Joined with ticket 08

Ticket 08 was implemented at the same time and reached the remote branch first. The two
commits of ticket 07 were made anew on top of it, so there is no merge commit.

- The conflicts were in `app.ts`, `player.ts`, `playback-session.ts` and the harnesses
  `app-harness.ts` and `tracks-harness.ts`. All lines of both sides are kept.
- A seek of the user closes the pop-up, moves the video and saves. Going to the
  remembered position on opening does not touch the pop-up. A session that closes gives
  up its pop-up first, then saves, then closes its tracks.
- `playback-session.ts` would have had about 325 lines. The user approved moving its
  interfaces, unchanged, to the new `src/core/session.ts`.
- **A defect of the two together, fixed with the user's approval:** a click on a Word goes
  back to the time of the click after the pause, but the stored position was that of the
  pause, 2540 instead of 2500 ms with the fake engine. `pauseAt` saves after the seek
  now. By the code Chrome would hardly have shown it, because its engine reports a pause
  later; that was not tried.
- `src/core/app.video-state-pop-up.test.ts` covers the two together. The first test failed
  before the fix, the other three with temporary changes of one line.

## Checks

These ran on ticket 07 alone, before it was joined with ticket 08. It changed `src/`,
`e2e/video-state.spec.ts` and the specification:

| Check | Changed input | Result |
| --- | --- | --- |
| Prettier, ESLint | the 86 changed files of code | clean |
| dependency-cruiser | `src/` | clean, 344 modules |
| Type checks: core, app, e2e, scripts | `src/`, `e2e/`; `vite.config.ts` imports `messages.ts` | clean |
| Vitest with coverage: core, platform, ui | `src/` | 1859 of 1859, thresholds of core met |
| Vitest: platform-webkit, `video-errors.test.ts` | `codes.ts`, by types only | **not run, see below** |
| Production build | `src/` | passes |
| Playwright, desktop | the build, `e2e/` | 91 passed |
| Playwright, mobile | the build | 34 passed, 57 skipped |

These ran again on the joined code, with the fix and the new tests in place:

| Check | Changed input | Result |
| --- | --- | --- |
| Prettier | the files edited to join the two | clean |
| ESLint | the 58 files that differ from ticket 07, then the two of the fix | clean |
| dependency-cruiser | `src/` | clean, 377 modules |
| Type checks: core, app | `src/` | clean |
| Type checks: scripts, e2e, before the fix | `messages.ts`, `e2e/` | clean |
| Vitest with coverage: core, platform, ui | `src/` | 2058 of 2058, thresholds of core met |
| Production build | `src/` | passes |
| Playwright, desktop | the build, `e2e/` | 94 passed |
| Playwright, mobile | the build, `e2e/` | 34 passed, 60 skipped |

**WebKit has to be checked in CI after the push.** In the environment of this session
WebKit crashed on every page, also on `about:blank` without any code of the project, so
no test ran in it. The cause was not found. The user decided to leave this check to CI,
which runs the whole gate. The last criterion of the ticket (QA-8) is ticked with this
reservation.

The skipped tests are those of the player in the mobile project, which has none yet.

Left out:

- the type check of `worker`, the `tooling` tests and the other five files of
  `platform-webkit`, because none of their inputs changed;
- `pnpm gate` as one command, because it would run those too;
- Prettier for the specification, because the project ignores Markdown.

## Fixes of the review

Behaviour:

- **The time stood still in a hidden tab,** because it was reported from animation frames
  only, so the writes of STORE-11 stored an old position. `VideoElementEngine` also
  reports on `timeupdate` now, and PLAY-18 names it. In Chrome, about 3 s after the tab
  was hidden, the stored position was 333 ms before the fix and 1375 ms after it, with
  the video at about 1475 ms both times.
- **`seekTo` to the duration** did not give `ended` at once, in the engine and in its
  fake, so a write at that seek stored the duration and not 0 (STORE-6). Both do now, and
  the contract tests it.
- **`open.state-unavailable`** is reported also when nothing is saved.
- **ERR-15** names the limit of 1 s for "Reload".

Structure:

- `TracksHarness` runs the real `createSaving`, `createAppSettings` and
  `createVideoStates` over the seam fakes (QA-1). One test had held only with the hand
  fake: the font size of the next video is the one last chosen (STORE-2), not 5 %.
  "Not copied" of the restored bytes is no longer tested, because the storage copies.
- New modules `src/core/hex.ts` and `live-record.ts` take the place of duplicates, as do
  the shared `nextVisit`, `pass` and `hold` of the tests. `KINDS` comes from `STORES`;
  no test was seen failing for that one.
- `SavedSession` is `SessionToSave`; `RecordPlace` is `RecordLocation`.

The review changed `src/core`, `src/platform`, `src/ui` and the specification. On the
fixed tree these passed: Prettier and ESLint on the changed files, dependency-cruiser
(381 modules), the type checks of core and app, the build, 2066 tests of Vitest (98.95 %
statements, 96.88 % branches, thresholds met) and 128 tests of Playwright, with 60
skipped. Left out:

- the type checks of `worker`, `scripts` and `e2e`, the `tooling` tests and the other five
  files of `platform-webkit`: they read no changed file;
- **`video-errors.test.ts` in WebKit did not pass:** it uses the changed engine, but WebKit
  still crashes in this environment. CI has to run it after the push.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `svelte-core-bestpractices`,
`playwright-best-practices`, `vitest`, `debugging`.

## Review
- Branch: `feat/mvp`
- Fixed point: `3909edd`
- Reviewed commit: `f3ea913`
- Fix decision: Fix all confirmed findings
- Fix commits: `5213f8c`
