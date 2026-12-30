# Handoff: ticket 08, clickable Words and empty Translation pop-up

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `e1c218f`
- Specification: `docs/specs/mvp.md`, `mvp-part-2.md` and `mvp-part-3.md` (normative)
- Ticket: `.scratch/mvp-impl/issues/08-clickable-words-empty-translation-pop-up.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md` to `mvp-05-handoff.md`

## Where things are

| Part | Files |
| --- | --- |
| Word splitting (POP-1 to POP-5, POP-20) | `src/core/subtitles/words.ts` |
| Translation source: seam, contract, fake | `src/core/translation/translation-source.ts`, `src/core/translation-source.contract.ts`, `src/core/testing/fake-translation-source.ts` |
| Pop-up of a Playback session and its Tabs | `src/core/translation/pop-up.ts`, `pop-up-tabs.ts`, `src/core/playback-session.ts` |
| Open panel, commands, order of Esc | `src/core/app.ts`, `commands.ts` |
| Clickable, highlighted Words | `src/ui/shared/SubtitleLayer.svelte`, `SubtitleTrackCues.svelte` |
| Desktop pop-up: placement, closing, Tabs | `src/ui/desktop/TranslationPopUp.svelte`, `TranslationTabs.svelte` |
| Dictionary settings panel, empty | `src/ui/desktop/DictionarySettings.svelte` |
| Panel that stays while the pop-up is open | `src/ui/desktop/Desktop.svelte` |
| End-to-end tests | `e2e/translation-pop-up.spec.ts` |

## Problems found and what was decided

All of these are changes of the specification, approved by the user.

- **Appendix B had no command for a click on a Word.** `pop.open` `{word}` is new.
- **The specification was silent on a Word that leaves the screen** while its pop-up is
  open. The pop-up closes and playback resumes as usual (POP-23).
- **It was silent on playback after the settings are opened from the pop-up.** The pop-up
  closes and the video stays paused (POP-24).
- **"The line of its Cue" did not cover a Cue of several lines.** The whole Cue counts
  (POP-16, POP-22).
- **A video runs on for a moment before the browser reports the pause.** It goes back to
  the time of the click (POP-7).
- Stop counts as a seek and a media key as play (POP-8). A button of the control panel
  runs its command before the click closes the pop-up (POP-17). The settings panel is at
  the left edge (UI-9).

## Decisions made on the way

- The pop-up is placed with CSS anchor positioning; no script measures anything.
- The highlight is white at 30 %, for hover and for the clicked Word alike.
- The registry of source types is empty (`translationSourceTypes: []` in
  `src/app/main.ts`), so the Tabs are tested with fakes only. They show running, not
  found, an error and articles as plain text; the rest belongs to ticket 10.
- Opening the pop-up or the settings does not take the focus. After a close the focus is
  on the page, and the keys work on.
- A click outside does not close the settings; the specification asks for that only for
  the pop-up. A click on a Word leaves the settings open under the pop-up, and Esc closes
  the pop-up first.
- The settings are a region, not a dialog. They lie under the Notices and the playback
  failure, and take the whole height while the control panel is hidden.
- By POP-20 to the letter: `10-20` is clickable, U+02BC is a letter also as a closing
  quote, and a soft hyphen splits a Word, although DICT-10 removes it from keys.
- After a playback failure since the click, closing never resumes, also after Retry.

## Differences from the specification

None known. The mobile UI (12), the contents of the settings and the import (09), the
article view and the "Dictionary settings" button (10) belong to later tickets.

## Risks and what to check

- **"Open" in the control panel while the pop-up is open** shows the file dialog and then
  closes the pop-up, so a video that was playing plays on behind the dialog. This follows
  POP-17 and POP-8 to the letter and has no test.
- **Words cannot be reached with the keyboard.** The `svelte-ignore` in
  `SubtitleTrackCues.svelte` names the rules this breaks.
- **A seek that no command has made,** such as one of the browser's own media controls,
  closes the pop-up and plays nothing (POP-8). It counts as a seek once the paused video
  stands more than 100 ms from where it first stood paused. This is tested on the fake,
  not with the media controls of a real browser.
- **A click on a Notice or on the playback failure closes the pop-up,** because it is a
  click outside.
- **The click area of a Word** is its inline text box, not the height of the line.
- **A lookup that fails with `app.unexpected-error`** shows in its Tab and as a Notice.
- **A dictionary imported while the pop-up is open** adds no Tab (ticket 10).
- **`shownIn: "browser-tab"`** is only declared; the seam has no URL for it yet.
- **Esc in fullscreen** is tested on the fake only, not in a real browser.

**Tests not seen failing first.** Most tests were seen failing, before the code or with a
temporary mutation. These were not:

- Words: the case of U+02BC.
- Pop-up in `core`: a paused video is neither paused nor moved, the end of the Cue, hiding
  the other track, seek steps and Stop, `pop.close` on a failed video before Retry, the
  seven commands that leave the pop-up open, a video that cannot be opened, settings
  opened while playing, sources read at the click, a closed pop-up that no longer follows
  its Word.
- Desktop: "runs its command, and then closes the pop-up" (Mute).
- The three end-to-end tests.

Several tests of closing the desktop pop-up and most tests of the settings panel were
written in one go, not one by one.

## Checks

The task changed `src/`, `e2e/`, the specification and the ticket. `pnpm gate` stopped at
its WebKit step, because WebKit is not installed where it ran. The steps after it were
run apart:

| Check | Changed input | Result |
| --- | --- | --- |
| Prettier | all changed files that it formats | clean |
| ESLint | the whole repository | clean |
| dependency-cruiser | `src/` | clean, 283 modules |
| Type checks: core, worker, app, scripts, e2e | `src/`, `e2e/` | clean |
| Vitest with coverage, as `gate:test` | `src/` | 1751 of 1751; 98.64 % statements, 95.98 % branches, thresholds met |
| Production build | `src/` | passes |
| Playwright, desktop and mobile | the build, `e2e/` | 115 passed, 47 skipped |

The 47 skipped tests are those of the player in the mobile project, which has none yet.
The type checks of `worker` and `scripts` ran as part of the gate. The ticket was closed
and this file written after these runs.

Left out:

- **`gate:test-webkit`: not run,** no WebKit. Its six test files import no changed file;
  they reach `commands.ts` only through type imports, which do not exist at run time. CI
  installs WebKit and runs it after a push: check its result;
- the Svelte autofixer, which the session was not allowed to run; svelte-check is clean.

## Merge with ticket 06

Ticket 06 was pushed to `feat/mvp` while this one was being implemented, from the same
fixed point, so a merge commit joins them. The work of this ticket alone is in the two
commits before the merge, `4b22479` and `08b2cce`.

- Five files had conflicts: `app.ts`, `commands.ts`, `commands.test.ts` and
  `playback-session.ts` of `src/core`, and `Desktop.svelte`. Both sides had added lines
  in the same place, and all of them were kept.
- Cue navigation is a seek of the user: it closes the pop-up and plays nothing (POP-8).
- A Subtitle offset or Frame rate correction that moves the Cue of the Word away closes
  the pop-up, and playback resumes (POP-23).
- `src/core/app.pop-up-playback.test.ts` has new tests for both. "Leaves the pop-up open
  while the Cue is still shown" was not seen failing.
- The feedback message lies over the pop-up for its 2 s and lets the pointer through. No
  test covers the two together.

On the merged tree every step of `pnpm gate` but `gate:test-webkit` passed: 1948 tests of
Vitest, 98.71 % statements and 96.3 % branches; 123 tests of Playwright passed, 55 were
skipped.

The first CI run of the merge failed on one test, "shifts to stay in the video area at
either edge" of `translation-pop-up-layout.test.ts`, and so did not reach WebKit. The line
of the test wraps when the system font is wide, which puts its last Word in the middle.
The pop-up was right; the line is now shorter. The `ui` tests failed in the same way with
DejaVu Sans as the only font, and that test passes with it now. The CI run of the fix,
`b0d49d0`, passed as a whole, WebKit included.

## Fixes of the review

The review changed `src/core`, `src/ui` and `e2e/translation-pop-up.spec.ts`. On the fixed
tree these passed: Prettier, ESLint, dependency-cruiser, the type checks of core, app and
e2e, the build, 1960 tests of Vitest (98.72 % statements, 96.37 % branches, thresholds met)
and 123 tests of Playwright, with 55 skipped. Left out:

- the type checks of `worker` and `scripts`: they read no changed file;
- `gate:test-webkit`: no WebKit; CI runs it after a push.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `svelte-core-bestpractices`,
`playwright-best-practices`, `vitest`, `debugging`.

## Review
- Branch: `feat/mvp`
- Fixed point: `e1c218f`
- Reviewed commit: `b0d49d0`
- Fix decision: Fix all confirmed findings
- Fix commits: `eb05d27`
