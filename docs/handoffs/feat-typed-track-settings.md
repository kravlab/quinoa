# Handoff: typing the Subtitle offset and the font size of a track

- Branch: `feat/typed-track-settings`
- Fixed point: `40b18d7`
- Specification and ticket: issue `kravlab/quinoa#3`; its body is the whole specification. The work closes only this issue.
- Earlier handoffs: none for this feature

## Where things are

| Part | File |
| --- | --- |
| The command `sub.set-offset`, the rounding of a font size | `src/core/commands.ts`, `app.ts`, `subtitles/track-place.ts`, `subtitles/font-size.ts` |
| Reading a typed text, showing an offset | `src/ui/shared/typed-values.ts`, `time.ts` |
| The field: its logic and its look | `src/ui/shared/controls/value-field.svelte.ts`, `ValueField.svelte`, used by `Stepper.svelte` |
| What the two settings give the field | `src/ui/shared/subtitles-menu/OffsetItem.svelte`, `TrackControls.svelte` |
| Presses beside an open field | `src/ui/shared/subtitles-menu/SubtitlesMenu.svelte` |
| The panel that stays, the ± and : buttons of the mobile UI | `src/ui/shared/player-view.svelte.ts`, `subtitles-menu.svelte.ts`, `src/ui/mobile/Mobile.svelte` |
| Tests of the field | `src/ui/desktop/value-field-*.test.ts`, `src/ui/mobile/value-field.test.ts` |
| End to end | one test in `e2e/subtitle-timing.spec.ts` |
| MVP specification | `docs/specs/mvp.md` (PLAY-10, 13, 15, 27, 28, SUB-31, 40), `docs/specs/mvp-part-3.md` (Appendix B) |

## Decisions beyond the ticket, approved with the plan

- `.5`, `23.` and spaces around the text are accepted. An offset whose milliseconds are not a safe integer is not a value.
- Text that was not changed is not applied when the field is left or on Enter.
- Switching to another window is not leaving the field.
- A press on -, + or "Reset offset" with an open field does not move the layout before the click, and the focus ends on the
  pressed button.
- The order in the mobile UI is `[-] [±] [field] s [:] [+]`. After ± the digits stay selected.

## Problems found and what was done

- **The Subtitles menu closes when the focus drops to the page.** The value button and the field are therefore both in the
  page for a moment while one takes the focus from the other, with `flushSync` between the steps.
- **A press beside the open field would close it before the click came,** and the pressed button would move away from under
  the pointer. The menu prevents the default of `mousedown` there and moves the focus on `click`, before the click acts.
- **A held Enter would open the field again** that the same press has closed. The value button ignores a repeated Enter.

## Decisions made on the way

- The input is uncontrolled: its text is read from the element.
- Up and Down with a modifier key are left to the browser. While an input method is composing, every key stays in the field.
- Esc on ± or : closes only the field too.
- The buttons ± and : appear only for the offset: a font size has no use for them.
- `parsePercent` neither rounds nor clamps; `core` does both.

## Risks and what the reviewer should check

- **No real phone has been tried:** the on-screen keyboard, whether it shows a decimal separator, and how the menu fits above
  the keyboard.
- **"Reset offset" looks unusable while an offset is typed over an applied 0.** It works, but it is marked `aria-disabled`
  until the text is applied. The component test needs `force: true` for this click.
- At 320 px the field shows about 6 characters; longer text scrolls in it.
- `ValueField.destroy()` has no test that fails without it: on an unload the focus leaves first and closes the field.
- RED was not shown for every test:
  - `core`: the feedback of a set offset, "is told when an offset is set", the command while no file is loaded, the step from
    a size of 0.1 % (5.3 to 5.8 and back) and the rows 5.04, 1.96 and 10.04;
  - texts: the tables of what is not a value, the largest safe integer, an offset of -0.4 ms and the feedback of 23125 ms;
  - UI: ± on `23` and on `+7`. The keys of the player in the field and the error colours were red only under a mutation that
    changed more than one thing.
- Expected numbers changed in existing tests: the counts and lists of controls in `src/ui/desktop/layout.test.ts`,
  `encoding-layout.test.ts` and `subtitles-menu.test.ts` (two value buttons more in each row), and the font sizes that were
  rounded to 0.5 % in the tests of `core`.

## Checks

Run on the final state of the code; the input of each is the changed files under `src/` and `e2e/`:

| Check | Result |
| --- | --- |
| `prettier --check` and `eslint` on the changed files | clean |
| `depcruise --config .dependency-cruiser.js src scripts benchmarks` | no violations |
| `tsc` with the configurations `core`, `worker`, `scripts` and `e2e`; `svelte-check` | no errors, no warnings |
| `vitest related` with the changed files, without the project `platform-webkit` | 208 of 389 files, 2110 tests passed |
| The 22 changed test files, by name | 357 tests passed |
| `vite build` | built |
| `playwright test` in the projects `desktop` and `mobile` | 277 passed, 23 skipped by their own conditions |

Left out:

- the project `platform-webkit`: its tests are about decoding and the video engine and use nothing that changed;
- the coverage: CI measures it;
- the end-to-end projects `new-version` and `update`: they test the update of the service worker, not the menu. CI runs them;
- `gate:hunspell-tests`: it downloads test data for the Hunspell check, which reads nothing that changed. Without the data one
  test of the project `core` fails when the whole project runs;
- the smoke test on Android: it needs a device;
- the documents: no check reads them.

## Suggested skills

`code-review` with `review-feedback`, `code-quality` and `investigation`; for fixes `tdd`, `debugging`, `dev-workflow`,
`git-workflow`, `svelte-code-writer` and `playwright-best-practices`.

## Review

- Branch: `feat/typed-track-settings`
- Fixed point: `40b18d7`
- Reviewed commit: `4e138de`
- Fix decision: Fix all confirmed findings
- Fix commits: `a95baa6`

All 11 findings (7 on standards, 4 on the specification) were confirmed and are fixed; none was rejected.

What no longer holds above:

- The class of the field is `ValueFieldState`. The mobile UI offers the buttons ± and : through the Svelte context of
  `src/ui/shared/controls/sign-and-colon.ts`, not through `player-view.svelte.ts` and `subtitles-menu.svelte.ts`.
- A held Esc closes only the field or the list, never the Subtitles menu too: the menu ignores the repeats of the key.
- Up and Down on a typed font size outside the range step from the nearest end of it: 12 and Down give 9.5.

Left to know: in the mobile test "brings the previous value back when the field is left", RED was shown for the value that
comes back, but not for the offset that stays the same.

Checks of the fixes, all passed without warnings: Vitest on the tests that depend on changed files (111 files, 995 tests),
Playwright in `desktop` and `mobile` (277 passed, 23 skipped), Prettier, ESLint, dependency-cruiser, `svelte-check`, the type
checks of `scripts` and `e2e`, and `vite build`. Left out: the type checks of `core` and `worker`, which read no changed file;
the project `platform-webkit`, the end-to-end projects `new-version` and `update` and `gate:hunspell-tests`, for the reasons
above; and the smoke test on Android, which needs a device.
