# Handoff: ticket 03, full desktop player controls

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `910b3fc`
- Specification: `docs/specs/mvp.md`, `mvp-part-2.md` and `mvp-part-3.md` (normative)
- Ticket: `.scratch/mvp-impl/issues/03-full-desktop-player-controls.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md`, `docs/specs/mvp-02-handoff.md`

## Where things are

| Part | Files |
| --- | --- |
| The open video: controls, failure, Retry | `src/core/playback-session.ts`, `open-engine.ts`, `player.ts` |
| Rules of speed and sound | `src/core/speed.ts`, `sound.ts` |
| Fullscreen seam, fake, contract, implementation | `src/core/fullscreen.ts`, `testing/fake-fullscreen.ts`, `fullscreen.contract.ts`, `src/platform/document-fullscreen.ts` |
| Key table | `src/ui/desktop/bindings.ts` |
| Panel, Speed menu, volume | `src/ui/desktop/ControlPanel.svelte`, `SpeedMenu.svelte`, `Volume.svelte` |
| Hiding of the panel | `src/ui/desktop/panel-visibility.svelte.ts`, wired in `Desktop.svelte` |
| Inline failure | `src/ui/desktop/PlaybackFailure.svelte` |
| End-to-end tests | `e2e/player-controls.spec.ts`, `fullscreen.spec.ts`, `panel-hiding.spec.ts`, `playback-failure.spec.ts`; shared helpers in `e2e/fixtures/player.ts` |

## Decisions

Approved by the user where the specification was silent. The first three are new
rules of the specification:

- **PLAY-24:** after a successful Retry the video is paused. While the error is
  shown, seeking and Stop change the position that Retry reopens at, and play/pause
  does nothing. A failed Retry leaves the error.
- **PLAY-25:** the keys of the open Speed menu. Space stays play/pause there.
- **PLAY-26:** setting the volume with the slider unmutes. Volume and mute stay for
  the next video.
- Held keys repeat only for the seek and volume commands.
- The panel lies over the video. It goes together with the cursor and the open Speed
  menu. A mouse move and Tab bring it back, any input gives a shown panel its 3 s
  again, and a held mouse button counts as input.
- The actions of codes have a narrow type of their own. The text
  `command.play.toggle`, which was never shown, is removed.
- The engine reports the new time at once on a seek, so that quick steps add up.
- Fullscreen takes the whole page, so Notices stay visible.

## Differences from the specification

None known, except the open question about Esc below. The parts of the rules that the
ticket gives to later tickets are not done here.

## Risks and what to check

- **Esc in fullscreen with the Speed menu open (PLAY-25).** The app closes only the
  menu, and a test shows it. But a key pressed by Playwright does not set off the
  browser's own exit from fullscreen: on a page without any key handler the page
  stayed in fullscreen. A browser with a real keyboard probably leaves fullscreen
  itself. Not verified; it needs a try by hand.
- **The filter for a resting pointer** (`onpointer` in `panel-visibility.svelte.ts`)
  is checked by component tests only. It is for a pointer move that a browser sends
  when the layout changes. The headless browser of the tests sent none, and a
  browser with a real mouse was not tried.
- **Two quick seek steps** have no test that runs both in a row. The engine contract
  checks that a new time is reported at once, and tests of `core` check single steps.
  All fixtures are 5 s or shorter, so no end-to-end test can show it.
- **Retry of a file that is cut off** works, but Play then breaks again almost at
  once, because the position is where the data ends. Stop and Retry play it from the
  start.
- **Retry uses the same picked file.** A file that was replaced on the disk stays
  unreadable. Retry does not clamp the position to the new duration.
- **An error after a superseded Retry** could be swallowed, because `adopt` runs
  inside the `try` in `player.ts`. This is very unlikely.
- **At 320 × 600 with two Notices and the failure**, Retry and Open file are cut off
  by the panel until the user scrolls or closes a Notice. The message layer passes the
  pointer to the picture, so its scroll bar cannot be dragged.
- **Up and Down belong to the volume** everywhere while a video is open, so they do
  not scroll a long stack of Notices.
- **The time slider could stay held** when a drag ends at the value it started from,
  because the browser then sends no `change`. The code before this ticket had the
  same path.
- **A hidden panel is gone for screen readers too.** Tab brings it back.
- **`preservesPitch`** is the default of the browser. It is pinned by tests and not
  set by the code (PLAY-4).
- **The fake engine reports `ended: false`** after a seek exactly to the end. A real
  `<video>` may report `true`. Not verified.
- **Fullscreen that is not available** is tested with the fake only, not in
  `platform`.
- **`reachable` in `layout.test.ts`** scrolls to an element before it checks it, so it
  may miss content that is pushed out of a page that scrolls. This is an inference.
- **`panel-hiding.spec.ts` waits in real time**, with margins of about 2 s on a video
  of 10 s. It passed in every run here, but a very slow machine could break it.
- `player-engine.contract.ts` has 299 lines. The next addition needs a split.
- `app.playback.test.ts` and `testing/broken-video.ts` have similar helpers.

**Tests not seen failing first.** The 20 end-to-end tests and the tests of the hiding
panel and of the failure were shown to fail with temporary mutations. Not shown: the
speed of the next video (`player-controls.spec.ts`), `preservesPitch`, and the
resting pointer end to end. In the Stop test only `currentTime` can fail, because the
video would be paused at its end anyway.

## Checks

The task changed code and tests in `src/`, `e2e/` and the specification.

| Check | Changed input | Result |
| --- | --- | --- |
| Prettier | all 71 changed files | clean |
| ESLint | the changed code | clean |
| dependency-cruiser | `src/` | clean, 145 modules |
| Type checks: core, app, e2e | `src/`, `e2e/` | clean |
| Vitest: core, platform, ui | `src/` | passes, part of the 630 below |
| Vitest with coverage, as `gate:test` | `src/` | 630 of 630; 98.76 % statements, 96 % branches, thresholds of `core` met |
| Vitest: platform-webkit | the `<video>` engine | 23 of 23 |
| Production build | `src/` | passes |
| Playwright, desktop and mobile | the build, `e2e/` | 100 passed, 32 skipped |

The 32 skipped tests are those of the player in the mobile project, which has none
yet. `gate:test` also ran the `tooling` tests, whose inputs this ticket did not change.
This file and the status of the ticket changed after these runs.

Left out:

- the type checks of `worker` and `scripts`, because none of their inputs changed;
- the Svelte autofixer, which needs a download with a tool that is not allowed here;
- CI, which runs after a push.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `svelte-core-bestpractices`,
`playwright-best-practices`, `vitest`, `debugging`.

## Review
- Branch: `feat/mvp`
- Fixed point: `910b3fc`
- Reviewed commit: `13e5eb8`
- Fix decision: Fix all confirmed findings
- Fix commits: `9b66122`
