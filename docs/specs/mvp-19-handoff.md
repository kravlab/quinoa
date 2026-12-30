# Handoff: ticket 19, the unstable test of the sheet on its way out

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `15c8c21`
- Specification: `docs/specs/mvp-part-2.md`, POP-8 and POP-19 (normative); no rule changed
- Ticket: `.scratch/mvp-impl/issues/19-unstable-sheet-swipe-test.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md` to `mvp-18-handoff.md`; ticket 12 made the sheet, ticket 16 has the
  failed run

## Where things are

| Part | File |
| --- | --- |
| The test of the ticket | `src/ui/mobile/translation-sheet-swipe.test.ts` |
| A second unstable test, found on the way | `src/ui/mobile/touch-feel.test.ts` |
| The comment of `clickText` | `src/ui/shared/testing/translation-pop-up.ts` |

Only tests and a comment changed. The app is as it was: both defects were in the tests.

## Problems found and what was decided

The user decided both fixes.

**The test of the ticket**

1. `sheetShown()` gave `false`: the sheet had closed, and the tap had opened no new one.
2. The tap missed the Word. Once the sheet had closed, the Cue went down from 356 to 448 px, and the tap went to 362 px.
   So the guess of the ticket is right, but the miss is a consequence.
3. The sheet had closed before the tap arrived: the fake timer of `LEAVE_MS`, 150 ms, had run out.
4. Vitest moves a fake time on by 50 ms every 50 ms while a click of `userEvent` is under way
   (`advanceFakeTimersWhilePending` in `@vitest/browser`).
5. Root cause: the test took it that only `pass` moves the time, but tapped with a command that moves it too. A tap of
   more than 150 ms was too late; that of the failed run took 182 ms.

The fix: the test taps with `tap` of `testing/touch.ts`, on what lies in the middle of the Word. Its events are sent in
the page at once, and the time stands still. No assertion changed. Offered and not chosen: the same without the comment
at `clickText`, and an end-to-end test instead, which would have to tap within 150 ms of real time.

**`touch-feel.test.ts`, "shows that it is pressed by its own look, not by the browser's"**

It failed in runs with many parallel pages. Its `expect.poll` gave up 1000 ms after the click was asked for, and on a
loaded machine the button is pressed about then or later: after 981 to 1175 ms in the probes that failed so. The fix:
the look is read by a listener as the button is pressed. Offered and not chosen: to poll from the press on, and a longer limit.
The user asked for this fix in this session; it is not part of the ticket.

## Risks and what to check

- **The tap of the first test no longer comes from the browser.** `document.elementFromPoint` still finds what lies at
  the Word, but not where Chrome would send a touch. Nor do microtasks run between the listeners of one event, as they
  do for an event of the browser. `e2e/mobile-pop-up.spec.ts` taps a Word above the open sheet, not above one that
  leaves.
- **Other tests also click while their time is fake.** Seven files that do, 75 tests, passed once on a page slowed
  30 times. The rest was only read: no other wait there is as short as 150 ms.
- **The pressed look has to be there with `pointerdown`.** One that came a moment later would now fail the test.

## Checks

Run on the Node of the session, which is not the version of `.node-version`.

| Check | Input that changed | Result |
| --- | --- | --- |
| Prettier, ESLint on the three changed test files | all three | clean |
| dependency-cruiser | `src/` | clean |
| Type check of `tsconfig.app.json` | all three | clean |
| Vitest `ui`, the tests related to the first two changes | those two | 233 passed |
| Vitest `ui`, `src/ui/mobile`, ten runs | all three | 262 passed in each |

The related tests ran before `touch-feel.test.ts` changed, which no other test reads.

- **Before and after, the test of the ticket:** on a page slowed 30 times (`Emulation.setCPUThrottlingRate`) the old
  test failed in 5 of 5 runs, at the line and with the message of the ticket. The new one passed in 10 of 10.
- **Before and after, `touch-feel`:** the old test failed in 2 of 3 runs with 24 parallel pages, passed in 8 later ones,
  and failed in 3 of 3 with 48. The new one passed in 5 of 5 with 24 and in 5 of 5 with 48.
- **Mutations,** all undone: the first test fails when a leaving is not taken back and when the sheet is not put back in
  its place, the second when a button has no pressed look.

Left out: all other projects of Vitest, the other type checks, the build and Playwright. None of them reads a changed
file. So the whole `pnpm gate` did not run.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `debugging`, `tdd`, `vitest`.

## Review
- Branch: `feat/mvp`
- Fixed point: `15c8c21`
- Reviewed commit: `4896dc9`
- Fix decision: Fix all confirmed findings
- Fix commits: `2cbef42`
