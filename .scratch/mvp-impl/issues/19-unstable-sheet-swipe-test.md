# 19: The unstable test of the sheet on its way out

One test failed once in a `pnpm gate` on commit `84a29fa`, in a new cloud
session: `src/ui/mobile/translation-sheet-swipe.test.ts`, "stays for that
Word, at its place, with the video paused (POP-8)", at line 131. The sheet
was closed after the tap on another Word, where it has to stay:
`expect(sheetShown()).toBe(true)` got `false`. The other 4001 tests passed.

On the same commit and the same Node version, the whole gate passed in
another container, and so did three more runs of this file alone.

The cause is not known. What is known:

- The sheet closes 150 ms after the finger lets it go (`LEAVE_MS` in
  `src/ui/mobile/swipe.ts`). In the test this wait runs on the fake time.
- The movement of the sheet and the tap run in real time. The tap took
  182 ms in the failed run.
- A guess, not checked: the tap did not hit the Word, so nothing took the
  leaving back before the test moved the fake time on.

A failure stops the gate, and with it the deploy of `main` (QA-8).

**What to build:** The cause is found, and the test or the sheet is fixed
at the cause: no retry, and no weaker assertion.

**Blocked by:** None

**Status:** resolved

- [x] The cause is named and shown by a run that fails because of it.
- [x] The test passes in repeated runs under load.

## Comments

### The cause and the fix

The guess is right, but the miss is a consequence. Vitest moves a fake
time on for as long as a click of `userEvent` takes. A tap of more than
150 ms let the sheet close and the Word move away before it arrived. The
sheet works as it has to; the test now sends the tap in the page, where
the time stands still.

Two changes go beyond this ticket: the comment of `clickText` warns of
the moving time, and the test of the pressed look in
`src/ui/mobile/touch-feel.test.ts`, which failed under load too, is fixed
at its own cause. The user decided the fix of that test.

The runs that show both are in `docs/specs/mvp-19-handoff.md`.
