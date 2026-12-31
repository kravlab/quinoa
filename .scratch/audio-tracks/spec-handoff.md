# Handoff: switching between the Audio tracks of a video

- Branch: `feat/audio-tracks`
- Fixed point: `c6cd0fe`
- Specification: `.scratch/audio-tracks/spec.md`, without tickets; the reason for the way it works is in
  `docs/adr/0004-audio-track-by-changed-header.md`
- Earlier handoffs: none for this feature

## Where things are

| Part | File |
| --- | --- |
| Reading the header, the tracks and the places to change | `src/core/audio/` (`audio-header.ts` is the entry), `matroska/`, `mp4/` |
| Which Audio track a video opens with (the six rules) | `src/core/audio/audio-choice.ts` |
| Choosing, remembering, the key, a failed switch, Retry | `src/core/audio/session-audio.ts`, `audio-switch.ts`, `src/core/open-engine.ts` |
| The interface of the engine and its contract | `src/core/player-engine.ts`, `player-engine-audio-tracks.contract.ts` |
| The `<video>` engine: the changed `Blob`, holding the playback during a switch | `src/platform/audio-tracks-of.ts`, `audio-track-switch.ts`, `held-playback.ts`, `load-metadata.ts` |
| The test that holds how Chromium picks a track | `src/platform/audio-track-picking.test.ts` |
| The Audio menu, and what it shares with the Speed menu | `src/ui/shared/controls/AudioMenu.svelte`, `PanelMenu.svelte` |
| The texts | `src/ui/shared/audio-track-text.ts`, `messages.ts` |
| End to end | `e2e/audio-tracks.spec.ts`, `e2e/fixtures/heard-tone.ts`, one test in `e2e/android/smoke.spec.ts` |
| Fixtures | `scripts/video-fixtures.ts`, `tests/fixtures/video/{two-audio.mp4,two-audio.mkv,two-audio.webm,ac3-audio.mkv}` |

## Problems found and what the user decided

- **An MP4 without an enabled Audio track that can be played is silent by itself.** The app now switches one on when such
  a video opens.
- **No test held the line `anchor-scope` of `PanelMenu.svelte`,** without which the Speed menu opens over the Audio
  button. `src/ui/mobile/layout.test.ts` now opens both menus; it fails on all five screens without the line.
- **The end-to-end test of the menu could end after its 4 s clip on a slow machine.** It plays at half speed now. The panel
  then hid before the click (PLAY-10), so `showPanel` in `e2e/fixtures/controls.ts` brings it back first.
- **The first CI run failed in "stays at the end after a switch".** After a move to the end Chrome can send `seeked` while
  `ended` is still false (15 of 250 moves on a loaded machine). It turns true 1 to 2 ms later, with no event, so the engine
  went on reporting that the video had not ended. By the code, a plain move to the end while paused had the same fault
  before this feature, and the end was then stored as the position. The user chose to fix the engine: a position at the
  duration is always the end, and `HeldPlayback.restore` goes by the state it holds. This fix is a commit of its own. The
  test passed 52 of 52 times under load after it, and failed 1 of 14 times before.

## Decisions beyond the specification, approved with the plan

- The Speed menu and the Audio menu share one component, extracted from `SpeedMenu.svelte`.
- The number of an Audio track, from 1 in the order of the file, is its id in the command, the engine and the Video state.
- Languages are brought into their canonical form; `.mov` files get a table of the old Macintosh language codes.
- The name of an Audio track of an MP4 comes only from `udta/name`.
- The CRC-32 of a changed MKV element is computed again.
- `.3gp` files get no list.
- Choosing the Audio track that is heard already is remembered, with no reload and no feedback message.
- When the Audio track cannot be put in place while a video opens, this is only logged; after Retry it is a Notice.

## Decisions made on the way

Reading the header:

- One level of `SeekHead` is followed, and the `Tracks` data is read at once, up to 4 MiB. An entry without a type or a
  codec, or an impossible box size, makes the whole header not understood: the video plays as before, without the menu.
- `A_MS/ACM` tracks show as not playable. An `mp4a` without a readable `esds` counts as AAC-LC. HE-AAC v2 is recognized only
  by the explicit object type 29.
- The browser is asked for Opus and Vorbis as WebM, for PCM as WAV and for MP2 as `audio/mpeg; codecs="mp2"`.
- An empty language is none; an `elng` without a language falls back to `mdhd`; both Chinese Macintosh codes give `zh`.

The engine and the app:

- An unknown or unplayable number is a `RangeError`; after a playback error every switch is rejected.
- A failed switch loads the very source that was heard before. A refused `play` after the reload leaves the new Audio track
  in place and the video paused.
- Reading the header has no timeout: one that never ends holds up the opening until the video is closed.
- A preference with a name and no language looks for the name in any language.
- A choice after a failed Retry stays stored. An Audio track with neither language nor name does not change the preference.
- A failed switch at the opening that a newer choice has replaced is dropped, not logged.

The UI:

- **The buttons of the mobile panel take one row more with the Audio button on three screens:** 320 by 568 px 4 rows, 360 by
  740 px 3 rows, 740 by 360 px 2 rows. Less room beside the texts would have changed the panel without the button too.
- The desktop menu is placed by CSS anchor positioning, as the mobile one was. In a low window with a wrapped panel the
  Speed menu now stops at the top of the window.
- The desktop Audio menu does not avoid the Notices, as the Speed menu does not (ERR-8).
- `docs/specs/mvp.md` and part 2 changed in PLAY-25, PLAY-28 and ERR-8 too, which the specification does not name: they say
  now that they hold for the Audio menu.

## Risks and what the reviewer should check

- **Android has not been tried.** The smoke test needs a device and runs only in CI. A copy of its body passed 5 of 5 times
  in the project `mobile`. `heardTone` waits 3 s for a sound, which `QUINOA_ANDROID_TIMEOUT_SCALE` does not stretch.
- **Branded Chrome, real films and a hidden tab during a switch have not been tried.** Files over 4 GiB were tested only with
  a sparse fake file, and the Macintosh language codes only on built bytes.
- **`max-height: stretch` of the desktop menu needs Chrome 138** and `anchor-scope` Chrome 131. In an older one a long list
  may not fit into a low window. The specification names no oldest version.
- The picture may be blank for a moment while a switch reloads the file.
- RED was not shown for every test: the cut-off `alac` box, a track without a sample description, four of the switch tests
  of the engine, "reports an error that came while the header was read", some later tests of `app.audio-*.test.ts`, and "is
  not there" with fewer than two Audio tracks. Some tests were written in small groups.
- Not covered by a test: one branch in `matroska.ts`, and a choice before the App settings are read, a state that the app
  cannot reach.
- Small helpers of the tests are there twice: `audioTrack` in `fake-player-engine.test.ts`, `storedSettings` in
  `app.settings.test.ts`, the type `Tone` in `e2e/fixtures/heard-tone.ts`.

## Checks

Every one passed.

| Check | Changed input | Result |
| --- | --- | --- |
| Vitest with coverage, all projects but WebKit | `core`, `platform`, `ui`, `scripts` and shared test helpers | 380 files, 4717 tests, thresholds hold |
| Vitest `platform-webkit`, the tests that depend on changed files | `load-metadata.ts` | 10 tests |
| Playwright, `desktop`, `mobile` and `update` | the production build | 286 passed, 23 skipped by their own conditions |
| Prettier and ESLint | the changed code and tests | clean |
| dependency-cruiser | `src`, `scripts` | clean |
| Type checks: core, app, worker, scripts, e2e | each reads changed files | clean |
| `vite build` | `src` | built |

Run again after the fix of the first CI failure, with the same results: the whole project `platform` (37 files, 616 tests),
`platform-webkit`, Playwright, the build, dependency-cruiser, the type check of the app, and Prettier and ESLint on the
three changed files.

Left out:

- `gate:hunspell-tests` and `hunspell.suite.test.ts`: no input changed, and the suite needs a download.
- The Android smoke suite: no device; it runs in CI.
- The benchmarks: they measure dictionaries and the parsing of subtitles, which did not change.
- Prettier on the Markdown files: `.prettierignore` leaves them out.
- The Svelte autofixer: not installed.

## Suggested skills

`code-review`, `review-feedback`, `code-quality`, `investigation`; for fixes `dev-workflow`, `git-workflow`, `tdd`,
`debugging`, `svelte-code-writer`, `svelte-core-bestpractices` and `playwright-best-practices`.

## Review

- Branch: `feat/audio-tracks`
- Fixed point: `c6cd0fe`
- Reviewed commit: `8fe17be`
- Fix decision: fix all confirmed findings
- Fix commits: `704a4df`

Of the 15 findings (8 on standards, 7 on the specification) 14 are fixed. One proved to be wrong while it was being fixed:
`max-height: stretch` has no fallback in the source, but the production build adds `-webkit-fill-available` and
`-moz-available` by itself. The user chose to take that change out again.

What no longer holds above:

- `A_MS/ACM` tracks are told apart by the format number in their CodecPrivate. They stay unknown without a known number, as
  with A-law and μ-law, and for Opus: Chromium says that it plays Opus, but does not in `A_MS/ACM`.
- When an Audio track with an unknown codec stands before the first playable one, it is not known which one Chromium plays,
  and the App switches to the Audio track it chose when the video opens.
- The small helpers of the tests are there only once.

Left to know:

- Each format number that Chromium accepts was heard in Chromium on a generated clip. DTS in `A_MS/ACM` was not tried, nor a
  fragmented MP4.
- For the test "open a video by the other rules, and take its choice" RED was shown only for the choice, not for the opening.

Checks of the fixes, all passed without warnings: Vitest on the tests that depend on changed files (214 files, 2224 tests)
and in `platform-webkit` (10 tests), Playwright (286 passed, 23 skipped by their own conditions), Prettier, ESLint,
dependency-cruiser, the type checks of core, app and e2e, and `vite build`. The type checks of the worker and the scripts
were left out, because they read no changed file.
