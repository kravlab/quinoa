# Handoff: ticket 02, open and play a video, with Notices

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `4dc1a3c`
- Specification: `docs/specs/mvp.md`, `mvp-part-2.md` and `mvp-part-3.md` (normative)
- Ticket: `.scratch/mvp-impl/issues/02-open-and-play-video-with-notices.md`
- Earlier handoff: `docs/specs/mvp-01-handoff.md`

## Where things are

| Part | Files |
| --- | --- |
| App state, commands, codes, Notices, seams | `src/core/` (entry: `app.ts`) |
| Contract suites, run on real and fake | `src/core/*.contract.ts`, `src/core/testing/` |
| `<video>` engine, file dialog, Logger, global handlers | `src/platform/` |
| Texts and time format | `src/ui/shared/` |
| Player, panel, Notices, bindings | `src/ui/desktop/` |
| Composition root | `src/app/main.ts` |
| Video fixtures and their generator | `tests/fixtures/video/`, `scripts/video-fixtures.ts` (`pnpm fixtures:video`) |
| End-to-end tests, replaced file dialog | `e2e/open-video.spec.ts`, `e2e/fixtures/file-dialog.ts` |
| WebKit tests | project `platform-webkit` in `vitest.config.ts`, `pnpm gate:test-webkit` |

## Problems found and what was decided

1. **Chrome plays the sound of a video it cannot decode**, such as HEVC with AAC.
   Decision of the user: such a file counts as not opened. New rule OPEN-17.
2. **"Unexpected error" has no operation whose success ends its series.** Decision
   of the user: a command that is run after the failure and completes ends it. New
   rule ERR-21.
3. **The CSP blocked `blob:` URLs of videos.** `media-src 'self' blob:` was added to
   `headers.json` and to BUILD-4.
4. **A deleted file could be reported as an unsupported format in WebKit.** WebKit
   looks a file's size up when it is first asked for, and a file deleted by then
   sometimes counts as empty, so reading it succeeds. `LocalFile` now asks for the
   size when the file is picked. A first fix, which compared the number of bytes
   read, did not help and was removed. Seen with files of the origin private file
   system only.
5. **V8 coverage does not start with a WebKit project.** Decision of the user:
   `gate:test` leaves WebKit out and `gate:test-webkit` runs it without coverage.
   The same tests also run in Chrome, where they are measured.
6. **An error in a Worker reaches the page only as text and place**, and an
   unhandled rejection in a Worker not at all. Decision of the user: this part of
   ERR-14 moved to ticket 09, which has a new criterion for it.
7. **"has no duration while the browser knows none" failed once in CI.**
   `endlessVideo` took the first piece of a recording for the whole file, but on a
   slow machine that piece can end within the header. It now joins all pieces. With
   the CPU slowed down 20 times, the old helper gave a file that does not open in 27
   of 100 runs, the new one in none.

## Decisions made on the way

Approved by the user where the specification is silent:

- Closing the file dialog without a pick does nothing and gives no Notice.
- The control panel is shown only while a video is open.
- While a video is open, Space always means play/pause, also when a button has the
  focus; buttons are pressed with Enter.
- A video that opens removes the Notices `open.no-single-video` and
  `open.video-cannot-open`.
- A new pick gives up a video that is still loading.
- The file dialog cannot be driven by Playwright, so the end-to-end tests replace
  `showOpenFilePicker` with one that returns real handles.

Made during the implementation:

- `canPlay` of the `<video>` engine always answers yes, because Chrome denies the
  type of `.mov` files that it plays. Opening decides (OPEN-5).
- Expected answers that differ between browsers are pinned per browser with
  `inThisBrowser` (`src/platform/testing/per-browser.ts`).
- WebKit runs in a persistent context, because its default one has no origin
  private file system, and one test file at a time.

## Differences from the specification

OPEN-17, ERR-21 and the change of BUILD-4 were added to the specification with the
approval of the user. The full stack of ERR-14 for Workers is open until ticket 09.
The reviews of this ticket added, also with the approval of the user, that closing a
Notice is not a command: ERR-6 states it with the reason, and ARCH-7 names it as its
one exception. No other difference is known.

## Risks and what to check

- **CI depends on the speed of the Ubuntu package mirror.** The new step that
  installs WebKit downloads 221 MB of system packages on every run. In the first run
  of `34e7075` the mirror became very slow, and the job was cancelled at its 15-minute
  limit before `pnpm gate` started. The second attempt, without changes, passed; the
  step took 88 s. If it happens again: run the WebKit tests in a job of their own on
  the official Playwright image, or cache the packages.
- **The WebKit pins for HEVC, `.mov` and `.avi` depend on the GStreamer packages of
  the system**, not on the pinned Playwright version. They can change with the
  runner image.
- **The HEVC pins of Chrome assume that it has no HEVC decoder.** A machine that
  offers one would open these fixtures.
- **A cut-off MP4 ends in WebKit without an error**, while Chrome reports one. This
  was read as allowed, because PLAY-19 is about errors that the engine reports.
- **The real system dialog was not tested.** That it asks for several files is.
  A second dialog of the browser while one is open is prevented by `core`.
- **An error during playback is only state of the engine so far.** Showing it to the
  user (`play.failed`) and "Retry" come in ticket 03. `play()` after such an error
  does nothing.
- **A refusal of the browser to play** becomes an "unexpected error".
- **Without `showOpenFilePicker` the user cannot open a file** until the `<input>`
  implementation of ticket 12.
- **The arrow keys on the time slider** move by 1 % of the video and will meet the
  keys of Appendix B in ticket 03 and later.
- **A warning that newer Notices push out of the visible three** keeps the rest of
  its 6 s for when it comes back; the time out of sight does not count.
- **Closing a Notice** is a call of `core` without a command id, because a completed
  command would end the series of ERR-21 (ERR-6).
- The message `command.play.toggle` is in the catalog but never shown.
- Whether the browser's "ResizeObserver loop" message can appear as an "unexpected
  error" was not checked.
- The bytes of the fixtures are the same only with the same ffmpeg and fonts.
- The specification is three files now, each under 300 lines: `docs/specs/mvp.md`,
  `mvp-part-2.md` and `mvp-part-3.md`. The tickets name only the first one.
- **Tests not seen failing first:** parts of the `platform` tests (frame loop, moving
  the surface, a video broken before its start, a failed image, the pins), some UI
  guards (Space without a video and on the slider, at most three Notices), the pause
  while a play is still pending (`app.playback.test.ts`) and most of
  `e2e/open-video.spec.ts`. The drag tests of the slider use synthetic events.
- **`vite preview` keeps its lock for a few seconds** after Playwright kills it, so
  an end-to-end run started right after another one can fail to start its server.

## Checks

The task changed `package.json`, `vitest.config.ts`, code, tests, `headers.json` and
the end-to-end tests, which are inputs of every check, so the whole `pnpm gate` ran:

| Check | Result |
| --- | --- |
| Prettier, ESLint, dependency-cruiser | clean |
| Type checks: core, worker, app, scripts, e2e | clean |
| Vitest: core, platform, ui, tooling | 425 of 425 |
| Coverage | 98.55 % statements, thresholds of `core` met |
| Vitest: platform-webkit | 21 of 21, five more runs passed too |
| Production build | passes |
| Playwright, desktop and mobile | 80 passed, 12 skipped |

The 12 skipped tests are those of the player in the mobile project, which has none
yet. The tickets and this file changed after that run.

CI on GitHub passed for `34e7075` in its second attempt, with the whole `pnpm gate`.
For `fa527b9`, which changed only this file, it failed in the test of problem 7. After
the fix in `src/platform/testing/video-files.ts` these checks ran locally: Prettier and
ESLint on that file, the type check of the app, the `platform` tests that use it (54 of
54) and platform-webkit (21 of 21). For the CI run of the fix, see GitHub.

Left out: the Svelte autofixer, which was not run.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `svelte-core-bestpractices`,
`playwright-best-practices`, `vitest`.

## Review
- Branch: `feat/mvp`
- Fixed point: `4dc1a3c`
- Reviewed commit: `53edfcf`
- Fix decision: Fix all confirmed findings
- Fix commits: `d4b0b74`

## Review
- Branch: `feat/mvp`
- Fixed point: `4dc1a3c`
- Reviewed commit: `05fb466`
- Fix decision: Fix all confirmed findings
- Fix commits: `a4b553e`
