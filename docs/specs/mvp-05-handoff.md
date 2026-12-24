# Handoff: ticket 05, Subtitles menu, Track 2 and Subtitle encodings

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `1c9675e`
- Specification: `docs/specs/mvp.md`, `mvp-part-2.md` and `mvp-part-3.md` (normative)
- Ticket: `.scratch/mvp-impl/issues/05-subtitles-menu-track-2-encodings.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md` to `mvp-04-handoff.md`

## Where things are

| Part | Files |
| --- | --- |
| Encoding catalog (SUB-1, SUB-39) | `src/core/subtitles/encodings.ts` |
| Automatic choice (SUB-2 to SUB-4) | `src/core/subtitles/decoding.ts` |
| Detector: seam, contract, fake, implementation | `src/core/charset-detector.ts`, `charset-detector.contract.ts`, `testing/fake-charset-detector.ts`, `src/platform/charset-detector.ts` |
| Tracks of a session: places, loading, re-decoding, font size | `src/core/subtitles/track-place.ts`, `reading.ts`, `subtitle-track.ts`, `session-tracks.ts`, `load.ts`, `font-size.ts`, `track-number.ts` |
| Commands, actions of the codes, dialog for one file | `src/core/commands.ts`, `app.ts`, `codes.ts`, `file-access.ts` |
| Subtitle layer with two tracks | `src/ui/shared/SubtitleLayer.svelte`, `SubtitleTrackCues.svelte` |
| Subtitles menu | `src/ui/desktop/SubtitlesMenu.svelte`, `TrackRow.svelte`, `TrackControls.svelte`, `EncodingItem.svelte`, `TrackMarks.svelte`, `subtitles-menu.svelte.ts` |
| Keys 1 and 2, opening of the Encoding list | `src/ui/desktop/bindings.ts`, `Desktop.svelte` |
| Fixtures and their generator | `scripts/srt-fixtures.ts`, `tests/fixtures/srt/` |
| Encoding tests in Chrome and WebKit | `src/platform/automatic-encoding.test.ts`, `subtitle-encodings.test.ts`, `testing/misdetections.ts` |
| End-to-end tests | `e2e/subtitles-menu.spec.ts` |

## Problems found and what was decided

All of these are changes of the specification or of the approach, approved by the user.

- **`chardet` finds UTF-16 only by its byte order mark,** and such text passes strict
  UTF-8. SUB-2 got a step of its own for UTF-16 without a mark, before the detector.
- **The detector takes about 3 s for 10 MiB** and blocks the page. It examines only the
  first 256 KiB (SUB-2).
- **SUB-34 put Track 2 at the top of the screen.** It is the top of the picture now, as
  Track 1 is at its bottom.
- **The specification was silent on loading, re-decoding and the keys of the menu.**
  PLAY-27, SUB-43 and SUB-44 are new.

## Decisions made on the way

- New dependencies with exact versions: `chardet` 2.2.1, and `iconv-lite` 0.7.3 for the
  fixtures only.
- `sub.wrong-encoding` is reported before the other problem of the same text.
- Choosing the current encoding again reads the text again and brings a closed Notice
  back.
- A file in GBK is detected as gb18030, which contains it.
- The table of known misdetections is empty: all short fixtures are detected right.
- The end-to-end test of a misdetection uses a made-up Cue, "СТОЙ!" in KOI8-R, which
  the detector takes for ISO-8859-7.
- Closing a Playback session sets its tracks to null.
- `inOneDialog` in `app.ts` hands the promise on directly: one more microtask broke the
  `app.open-failure` test.
- A mark on a row is no alert of its own, because its Notice has told the same.
- When a row or a mark with the focus goes away, the focus moves to "Pick file". On the
  page it would close the menu.

## Differences from the specification

None known. The frame rate lists and Subtitle offset items (06), the storage of a manual
encoding (07) and the mobile UI (12) belong to later tickets.

## Risks and what to check

- **A large file whose first 256 KiB are plain ASCII** and whose other letters come
  later gives the detector nothing to work with.
- **The threshold for UTF-16** is a tenth of zero bytes at one parity. A text with
  almost no ASCII, line ends and digits included, could stay below it.
- **A very low window:** a tall stack of Notices can push Track 2 behind the panel or
  off the screen. Very many Cues can make the two tracks overlap.
- **During playback the panel can hide while the file dialog is open,** and the menu
  goes with it (PLAY-10, PLAY-27).
- **Closing a Notice with its button also closes the Subtitles menu,** because it is a
  click outside the menu.
- **The Encoding list closes on click, not on press,** so pressing outside and dragging
  away leaves it open.
- **Loss of the window focus** is tested with an artificial `focusout` event.
- **Two Playwright runs right after each other** sometimes failed to start: Vite
  reported that a preview server was still running. The cause was not looked into.

**Duplication to decide on.** It was left, because removing it changes existing files:

- `TrackMarks.svelte` repeats the sign, text and action markup and styles of
  `Notice.svelte`;
- `EncodingItem.svelte` repeats the movement by keys and the radio styles of
  `SpeedMenu.svelte`;
- `src/ui/desktop/testing/looks.ts` repeats helpers of `appearance.test.ts` and
  `layout.test.ts`;
- `e2e/fixtures/subtitle-text.ts` repeats helpers of `e2e/subtitles.spec.ts`;
- `scripts/srt-fixtures.ts` and `video-fixtures.ts` share the block that runs them only
  when called directly.

**Tests not seen failing first.** Most tests were seen failing, before the code or with
a temporary mutation. These were not:

- Decoding: the rows at the UTF-16 threshold and "leaves the detector out".
- The number of fixtures, and the font sizes 2 % and 10 %.
- Menu: unload with a swallowed `focusout`, loss of the focus by the window only.
- Encoding list: a click on a group name, a list that does not return with the menu, an
  old request that is ignored, the same track asked for twice, a request in the video
  opened next, layout and contrast.
- Marks: a new encoding that takes the mark away, a mark that stays when its Notice is
  closed.

Some of these mutations were refused by a safety check of the session and were not made
another way.

## Checks

The task changed `src/`, `e2e/`, `scripts/`, `tests/`, `vitest.config.ts`, the
dependencies and the specification. The whole `pnpm gate` ran to its end and passed:

| Check | Changed input | Result |
| --- | --- | --- |
| Prettier | all changed files that it formats | clean |
| ESLint | the whole repository | clean |
| dependency-cruiser | `src/`, `scripts/` | clean, 250 modules |
| Type checks: core, worker, app, scripts, e2e | `src/`, `scripts/`, `e2e/` | clean |
| Vitest with coverage, as `gate:test` | `src/`, `scripts/`, `tests/` | 1563 of 1563; 98.59 % statements, 95.9 % branches, thresholds met |
| Vitest: platform-webkit | the decoding and detection tests | 295 of 295 |
| Production build | `src/`, `chardet` | passes |
| Playwright, desktop and mobile | the build, `e2e/` | 112 passed, 44 skipped |

The 44 skipped tests are those of the player in the mobile project, which has none yet.
The type check of `worker` ran as part of the gate, although none of its inputs changed.
This file was written after these runs; no check reads it.

Left out:

- the Svelte autofixer, because it is not installed;
- CI, which runs after a push.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `svelte-core-bestpractices`,
`playwright-best-practices`, `vitest`, `debugging`.

## Review
- Branch: `feat/mvp`
- Fixed point: `1c9675e`
- Reviewed commit: `df3ce21`
- Fix decision: Fix all confirmed findings
- Fix commits: `3e3abbf`
