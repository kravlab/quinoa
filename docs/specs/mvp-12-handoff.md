# Handoff: ticket 12, mobile UI

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `d734aad`
- Specification: `docs/specs/mvp.md`, `mvp-part-2.md` and `mvp-part-3.md` (normative)
- Ticket: `.scratch/mvp-impl/issues/12-mobile-ui.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md` to `mvp-11-handoff.md`

## Where things are

| Part | Files |
| --- | --- |
| Mobile screen, its layers and what covers the subtitles | `src/ui/mobile/Mobile.svelte` |
| Control panel and its hiding (PLAY-10, PLAY-28) | `src/ui/mobile/ControlPanel.svelte`, `panel-visibility.ts`, `src/ui/shared/panel-timer.svelte.ts` |
| Bottom sheet (POP-18, POP-19, POP-25) | `src/ui/mobile/TranslationSheet.svelte` |
| Notices and their timer (ERR-6, ERR-8) | `src/ui/mobile/Notice.svelte` |
| Swipes of both | `src/ui/mobile/swipe.ts`, `finger.ts` |
| Dictionary settings (UI-9) | `src/ui/mobile/DictionarySettings.svelte` |
| System Back (UI-12) | `src/ui/mobile/system-back.ts` |
| Touch sizes and feel (UI-11) | `src/ui/mobile/touch.css`, `--control-size` in `Mobile.svelte` |
| `<input>` for files and its choice (STORE-14, STORE-20) | `src/platform/input-file-access.ts`, `file-access.ts` |
| What both UIs share now | `src/ui/shared/controls/`, `subtitles-menu/`, `reports/`, `translation/`, `dictionaries/`, `testing/` |
| Layer rule for `ui/shared` | `.dependency-cruiser.js`, `eslint.config.js` |
| End-to-end tests | `e2e/mobile-*.spec.ts`, `e2e/fixtures/` (`device.ts`, `controls.ts`, `file-input.ts`, `pointer.ts`, `sound.ts`) |

Most deleted files under `src/ui/desktop` were moved to `src/ui/shared`; review them as renames
(`git diff -M d734aad`). The handoffs of tickets 02, 06 and 10 still name the old paths. No new dependency, no version
change, no migration. `index.html` is unchanged.

## Problems found and what was decided

The user decided each of these. Where a rule is named, the specification says so now.

- **Desktop components** move to `ui/shared` instead of being repeated. Placement, input and timers stay in each UI.
- **When the `<input>` is used:** on the Android platform, or without `showOpenFilePicker` (STORE-20).
- **System Back** uses `CloseWatcher`. In fullscreen the browser may leave fullscreen first (UI-12).
- **The menus of the panel** go together with it (PLAY-28).
- **The sheet lies over the panel,** and Track 1 stands above the higher of the two (POP-25).
- **A menu that covers a Notice** on a very low screen is allowed in both UIs (ERR-8).
- **`ui/shared` must not import a UI:** a new rule in both linters, with tests.
- **The largest font with two-line Cues:** while the sheet is open, Track 2 covers the clicked Word of Track 1. Seen at
  360x740 and 844x390 with the 10 % font. Left as it is; the specification says nothing about it.
- **What only a real phone shows** is a new criterion of ticket 15.

One defect in shared code was found by the end-to-end tests and fixed: a tap on a Word right above the sheet went to
the sheet. `SubtitleTrackCues.svelte` now has its click handler on the Word itself (`onclickcapture`), where Svelte would
delegate a plain one to the root. That Chrome's touch adjustment causes it is an inference from the event log. The first
test of `e2e/mobile-pop-up.spec.ts` fails with a plain handler.

## Decisions made on the way

- **Swipes:** closed by 40 % of the size or by a flick of 0.5 px/ms over the last 100 ms. A mouse does not swipe. A
  non-passive `touchmove` listener prevents the default only during a swipe: without it Chrome dropped the next tap for
  about half a second after a flick.
- **Sheet:** it follows a finger that moves down only while nothing under the finger is scrolled. The Tabs are one row
  that scrolls sideways. On a screen up to 30rem high, the Word, the Tabs and the close button share a row.
- **Notices:** their actions stand side by side where there is room (`actionsInRow`), or one Notice filled half of a
  phone on its side. The time of a warning stops while a finger is on it.
- **Speed menu:** it has the height limit of the Subtitles menu, in `src/ui/shared/menu-height.ts`.
- **Dictionary settings:** they begin below the Notices, whose stack is limited so that Back stays in sight. The player
  behind them is `inert`. The playback failure is hidden until they close. "Change encoding" on a Notice closes them, or
  its list would open behind them.
- **Focus** goes to the title of the settings, not to Back, which a held Enter would press.

## Risks and what to check

- **No real phone was used.** Touches were emulated in Chrome, and Esc stands for the system Back action in the tests.
- **A long press in an article** selected no text in the emulation, and moving on dragged the sheet.
- **Flicks close to the limit** did not always close the sheet in the emulation, which delivers few moves.
- **A Word tapped during the 150 ms in which a swiped sheet leaves:** by reading the code the pop-up closes. Not tested.
- **`CloseWatcher`:** Chrome groups watchers that were made without a new user action, so one Back may close two things.
- **A Back action** does not restart the 3 s of the control panel.
- **A `cancel` event that never comes** would keep the `<input>` implementation waiting, and with it the next pick.
- **With a stack of Notices higher than the room above the panel,** Track 2 can end up behind the panel, as on desktop.
- **"Confirm remove"** ignores a tap within the double-tap time after "Remove", as on desktop.
- **"Opening the settings does not pause the video"** has no end-to-end test: the only way there is a pop-up, which has
  paused it. A component test covers that playback goes on behind them. Ticket 13 adds the app menu.
- **The settings in fullscreen** were only looked at in Chrome.
- **Safe areas:** there is no `viewport-fit=cover`, so nothing is padded for a notch.

**Tests not seen failing first.** Several tests were written in groups or against code that existed, and were then
proven with temporary mutations. These were not proven at all:

- In `Notice` tests: 48 px, the "Unload" action, Track 2 at 360x740.
- In the sheet tests: another Word, closing by the button, by a tap outside and by a tap on a Notice, the slider, the
  focus.
- The test that adds and removes a dictionary in the mobile settings.
- Three end-to-end scenarios: dictionaries, turning the phone, a tap outside the sheet.

## Checks

The task changed `src/ui/`, `src/platform/`, `src/app/main.ts`, `e2e/`, `tests/tooling/`, both linter configurations, the
specification and the tickets. The steps of `pnpm gate` were run one by one:

| Check | Changed input | Result |
| --- | --- | --- |
| Prettier | all changed files that it formats | clean |
| ESLint | all changed `.ts` and `.svelte` files | clean |
| dependency-cruiser | `src/` | clean, 658 modules |
| Type checks: app, scripts, e2e | `src/`, `tests/tooling/`, `e2e/` | clean |
| Vitest, project `ui` | `src/ui/` | 945 of 945 |
| Vitest, project `platform` | `src/platform/` | 494 of 494 |
| Vitest, the two linter tests of `tooling` | both linter configurations | 58 of 58 |
| Production build | `src/` | passes, no warnings |
| Playwright, desktop and mobile | the build, `e2e/` | 218 passed, 22 skipped |

The layer rule, the sentence of ERR-8, the tickets and this file were changed after the build and Playwright, which read
none of them. Prettier, ESLint, dependency-cruiser and the type check of the scripts ran again after the rule.

Skipped in Playwright: 9 scenarios of the mobile UI in the desktop project, and 13 in the mobile project. Those need
keys, a resting mouse, the volume control or the way back to the settings that ticket 13 adds.

Left out, as no input of theirs changed: Vitest `core`, `platform-pool`, `platform-webkit` and the other `tooling`
tests, with them the coverage thresholds, which only `src/core` has; `gate:hunspell-tests`. The type checks of `core` and
the Worker ran as well, without need, and are clean.

## The CI runs

`gate:test` failed in the runs for `4b9840e` (2 of 3420 tests) and `9eda99c` (1 of 3420), so CI ran neither the build
nor Playwright.

- **`src/ui/mobile/layout.test.ts`, the buttons on 360x740 took 3 rows, not 2.** Root cause: the width of a text button
  follows the font of the system. With DejaVu Sans, the second row needs 356 px of the 352 px there are; with the other
  fonts tried, about 340 px. Fixed in `ControlPanel.svelte`: "Subtitles" and "Open" have less room beside their text.
  The test failed with DejaVu Sans before the fix and passes after it, in CI too. It uses the font of the machine, so
  only a machine with a wide one guards this.
- **`src/ui/shared/SubtitleLayer.words.test.ts`, a Word under the pointer had no highlight.** The second run showed that
  `(hover: hover)` was false before the test hovered anything. The likely cause: `translation-sheet.test.ts`, which ran
  earlier both times, emulated a touch screen for one tap, and the browser in CI did not give the page its mouse back
  afterwards. This is an inference. It never came back locally, neither with one page at a time for all files nor with
  the stable build of Chrome, so only CI can confirm the fix.
- **The fix:** that component test and `testing/real-finger.ts` are gone. Without the emulation the test no longer
  caught its defect. `e2e/mobile-pop-up.spec.ts` catches it: with the old handler put back, its first test fails.
- **What is left:** the last test of `SubtitleLayer.words.test.ts` emulates a touch screen as well. It is older than this
  ticket, and a test of `(hover: hover)` in a file that runs after it could fail in CI the same way.

Checked after the fixes: the tests of `src/ui/mobile` with three fonts, the build and Playwright for mobile (107 passed,
13 skipped) for the panel; the two changed test files, Prettier, ESLint, the type check of the app and
`e2e/mobile-pop-up.spec.ts` for the rest. Left out: the desktop project of Playwright, as no code of the desktop UI
changed.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `debugging`, `tdd`, `svelte-core-bestpractices`, `gestures`,
`mobile-native`, `playwright-best-practices`, `vitest`.

## Review
- Branch: `feat/mvp`
- Fixed point: `d734aad`
- Reviewed commit: `e3c3844`
- Fix decision: Fix all confirmed findings
- Fix commits: `47cbc60`
