# Handoff: ticket 06, Frame rate correction, Subtitle offset and Cue navigation

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `e1c218f`
- Specification: `docs/specs/mvp.md`, `mvp-part-2.md` and `mvp-part-3.md` (normative)
- Ticket: `.scratch/mvp-impl/issues/06-frame-rate-offset-cue-navigation.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md` to `mvp-05-handoff.md`

## Where things are

| Part | Files |
| --- | --- |
| Frame rates and the pair of a track (SUB-28) | `src/core/subtitles/frame-rate.ts` |
| Time mapping (SUB-24, SUB-29) | `src/core/subtitles/timing.ts` |
| Values of a track, their changes and messages | `src/core/subtitles/subtitle-track.ts`, `track-place.ts`, `session-tracks.ts`, `src/core/feedback.ts` |
| Cue navigation (PLAY-7) | `src/core/subtitles/cue-navigation.ts`, `session-tracks.ts`, `playback-session.ts` |
| Commands | `src/core/commands.ts`, `app.ts` |
| Items of the Subtitles menu | `src/ui/desktop/FrameRateItem.svelte`, `OffsetItem.svelte`, `TrackControls.svelte` |
| List shared by the Encoding and frame rate items | `src/ui/desktop/MenuList.svelte`, `EncodingItem.svelte`, `subtitles-menu.svelte.ts` |
| Feedback message (SUB-37, SUB-42) | `src/ui/shared/FeedbackMessage.svelte`, `feedback-text.ts`, `time.ts` |
| Keys and panel buttons | `src/ui/desktop/bindings.ts`, `ControlPanel.svelte`, `Icon.svelte` |
| Menu below the Notices (ERR-8) | `src/ui/desktop/Desktop.svelte`, `SubtitlesMenu.svelte` |
| End-to-end tests | `e2e/subtitle-timing.spec.ts`, `cue-navigation.spec.ts`, `fixtures/subtitles-menu.ts` |

## Problems found and what was decided

All of these are changes of the specification approved by the user.

- **A frame rate could not be unset.** Both lists begin with "Not set", which is the
  default. The correction acts only while both sides are picked, and `fps` of
  `sub.set-frame-rate` may be null (SUB-28, SUB-30, Appendix B).
- **"Previous Cue" could stay where it was** when several Cues start together. It now
  goes to the last Cue whose mapped start is more than 1 ms before that of the
  reference Cue (PLAY-7).
- **"Next Cue" could seek past the end of the video.** It does nothing when the next
  Cue starts at or past the end (PLAY-7).
- **The frame rate lists had no keys.** They use those of the Encoding list (PLAY-27).
- **The taller menu covered the Close button of a Notice.** An existing end-to-end test
  found it. The open menu now stays below the stack of Notices and scrolls. Where that
  leaves less than 8rem, it keeps 8rem and may cover the stack (ERR-8).

## Decisions made on the way

- Left and Right always navigate Cues, also while the time or the volume slider has the
  focus. The sliders no longer move by them; Home, End, Page Up and Page Down still move
  the time slider. Two existing tests that said otherwise were changed.
- Z, X, Left and Right repeat while held; Backspace does not.
- Only a real change gives a feedback message. Loading a file resets the values without
  one. Zero is shown as `+0.0 s`, an unset side as `not set`.
- With both tracks hidden, navigation follows Track 2, as PLAY-7 literally says.
- "Reset offset" at zero is only marked as disabled, so that it keeps the focus.
- `core` gives the messages as an observable that holds the last one. A UI that begins
  to follow a session ignores what is there already.
- The message lies above the menu and the panel, and lets the pointer through. Its
  `role="status"` stands in a live region that is always there, because a status that
  comes together with its text may not be announced.
- The five buttons that move through the video form one group without gaps. Otherwise
  the last one wraps alone in a window of 320 px.

## Differences from the specification

None known. The Video state (07) and the mobile UI (12) belong to later tickets.

## Risks and what to check

- **A Cue exactly 1 ms long** is no longer active at its start plus 1 ms.
- **Several Cues that began before 0** all have 0 as their target, so "previous Cue" can
  stay at 0.
- **One frame rate changed while the other is "Not set"** moves nothing, but still shows
  a message.
- **Navigation right after opening a video does nothing** until its SRT file is read.
- **Navigation looks through all Cues,** but only when a key or button is pressed.
- **The message covers a part of an open menu** for 2 s.
- **The nested live regions** could make a screen reader announce a message twice. No
  screen reader was tried.
- **A low window:** at 320 by 360 the menu shows little of one track and has to be
  scrolled.
- `DEFAULT_TIMING` in `timing.ts` is used by tests only.

**Duplication to decide on.** It was left, because removing it changes existing code:

- `OffsetItem.svelte` repeats the "- value +" markup and styles of the font size in
  `TrackControls.svelte`;
- `SpeedMenu.svelte` still has its own handling of the focus and of closing, next to
  `MenuList.svelte`.

**Tests not seen failing first.** Most tests were seen failing, before the code or with
a temporary mutation. These were not:

- the rows of the three new commands in "does nothing when the place of Track n has
  none", and the table of handlers, which only the type check covers;
- "next at 0 gives 3001" of the Cues moved to before 0 by the offset;
- "is Track 2 also while both tracks are hidden";
- the order and the checked item of the frame rate list;
- Z and X with Alt or Meta, of which only Ctrl was seen;
- the centring of the message in the end-to-end test.

Two of these mutations were refused by a safety check of the session and were not made
another way. `OFFSET_STEP_MS` has no test of its own; the keys and buttons cover it.

## Checks

The task changed `src/core/`, `src/ui/`, `e2e/` and the specification. Every check with
a changed input ran on the finished code and passed:

| Check | Changed input | Result |
| --- | --- | --- |
| Prettier, ESLint | the changed files | clean |
| dependency-cruiser | `src/` | clean, 279 modules |
| Type checks: core, app, e2e | `src/`, `e2e/` | clean |
| Vitest with coverage: core, ui | `src/core/`, `src/ui/` | 1229 of 1229, thresholds of core met |
| Vitest: platform, the 7 files that import changed files of core | `commands.ts`, `app.ts` and others | 72 of 72 |
| Vitest: platform-webkit, `video-errors.test.ts` | `commands.ts` | 10 of 10 |
| Production build | `src/` | passes |
| Playwright, desktop and mobile | the build, `e2e/` | 120 passed, 52 skipped |

The 52 skipped tests are those of the player in the mobile project, which has none yet.

Left out:

- the type checks of `worker` and `scripts`, the `tooling` tests, and the other tests of
  `platform` and `platform-webkit`, because none of their inputs changed;
- `pnpm gate` as one command, because it would run those too;
- the Svelte autofixer, because it is not installed;
- CI, which runs after a push.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `svelte-core-bestpractices`,
`playwright-best-practices`, `vitest`, `debugging`.

## Review
- Branch: `feat/mvp`
- Fixed point: `e1c218f`
- Reviewed commit: `25516ed`
- Fix decision: Fix all confirmed findings
- Fix commits: `6fa82cb`
