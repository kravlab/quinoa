# Handoff: ticket 04, Track 1 from a same-name SRT

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `c62c17c`
- Specification: `docs/specs/mvp.md`, `mvp-part-2.md` and `mvp-part-3.md` (normative)
- Ticket: `.scratch/mvp-impl/issues/04-track-1-from-same-name-srt.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md`, `mvp-02-handoff.md`, `mvp-03-handoff.md`

## Where things are

| Part | Files |
| --- | --- |
| Subtitle model and format registry | `src/core/subtitles/model.ts`, `formats.ts` |
| SRT parser | `src/core/subtitles/srt/` |
| Decoding: seam, fake, contract, implementation, policy | `src/core/text-decoding.ts`, `testing/fake-text-decoding.ts`, `text-decoding.contract.ts`, `src/platform/text-decoding.ts`, `src/core/subtitles/decoding.ts` |
| Time mapping, lookup of Active Cues, the track | `src/core/subtitles/timing.ts`, `cue-index.ts`, `subtitle-track.ts` |
| Choice of the SRT file, loading, the tracks of a session | `src/core/subtitles/same-name.ts`, `load.ts`, `session-tracks.ts`, wired in `player.ts` and `playback-session.ts` |
| Codes and texts | `src/core/codes.ts`, `src/ui/shared/messages.ts`, `report-text.ts` |
| Picture size | `src/core/player-engine.ts`, `src/platform/video-element-engine.ts` |
| Subtitle layer | `src/ui/shared/SubtitleLayer.svelte`, wired in `src/ui/desktop/Desktop.svelte` |
| Timing test (QA-28) | `src/platform/subtitle-timing.test.ts` |
| End-to-end tests | `e2e/subtitles.spec.ts` |

## Problems found and what was decided

- **"Relative to the video height" did not say which height.** The user chose the
  picture as shown, without the black bars. The engine now reports the size of the
  picture (ARCH-9, SUB-36).
- **OPEN-3 did not say what an SRT file is.** The user chose the name only: it ends in
  `.srt` in any case. A subtitle file with another extension is ignored with the
  warning. `sub.format-not-recognized` is therefore tested in `core` only; the UI
  reaches it with the Subtitles menu of ticket 05.
- **A line that holds only tags** counts as blank (SUB-16).
- **A text stroke hid underlines.** Chrome painted the stroke over the line, so an
  underline came out black. The outline is made of eight text shadows instead, and
  `SubtitleLayer.paint.test.ts` checks the painted pixels.

The first three are changes of the specification, approved by the user.

## Decisions made on the way

Approved by the user with the plan:

- Broken timing lines in a row are one skipped block. A line of digits before a
  broken timing line is a block number.
- A Cue of only whitespace is empty and dropped silently.
- A `<font>` without a known colour pushes the current colour, so its closing tag pops
  the right one.
- A numeric entity that names no character stays as text.
- A time above the largest safe integer breaks its timing line.
- The actions "Change encoding" and "Unload" and the mark on the track's row come
  with ticket 05. Until then the codes have no actions.

Made during the work:

- Track 1 loads after the video has become the Playback session. The video does not
  wait for it. A session that is replaced meanwhile drops the load without a report.
- Base names are compared by `toLowerCase()`, without Unicode normalization.
- The texts of the `sub.*` codes name the file, not the track.
- Above the panel the text keeps a distance of its outline, 0.08em.
- `white-space: pre-line`: line breaks are kept, repeated spaces collapse.
- A tag name starts with an ASCII letter, so `<Шум>` stays as text.

## Differences from the specification

- **SUB-41, Word highlight:** the translucent background behind a highlighted Word is
  not there, because no Word can be highlighted yet. It moved to ticket 08.
- **Appendix A:** `sub.unparsable` and `sub.partly-skipped` have no actions and no
  inline mark until ticket 05.

The parts of the rules that the ticket gives to later tickets are not done here.

## Risks and what to check

- **File names in different Unicode forms** (NFC and NFD) do not match, so such an SRT
  is ignored with the warning.
- **A tall stack of Cues** runs off the top of the window. SUB-35 sets no limit.
- **One Cue that lasts the whole film** makes each lookup walk back over all earlier
  Cues. This follows the method that SUB-26 recommends.
- **Outlines of neighbouring runs.** The shadow of a run could darken the edge of the
  letter before it, as in `Hel<i>lo</i>`. This is an inference; the screenshots showed
  nothing wrong.
- **The distance above the panel** was checked with the fonts of the test browser only.
- **Right-to-left text** has no handling of its own and no test in the layer.
- **A change of the picture size during playback** is tested with an artificial
  `resize` event, because no fixture changes its size.
- **WebKit** does not run the decoding tests yet; QA-6 for them is part of ticket 05.
- **The end-to-end timing test** allows a lag of 0.1 s between the video and the screen.
  The test on the engine allows none.
- **OPEN-15:** code-point order cannot be told from UTF-16 order in a test, because
  matching names differ only in case.
- `SubtitleLayer.test.ts` has 287 lines, close to the limit of 300.

**Tests not seen failing first.** Most tests were seen failing, before the code or with
a temporary mutation. These were not:

- Parser: digits before a timing line, `</font >`, and the shape of the colour table.
  The first colour and registry tests failed only because the module was missing.
- Decoding: empty bytes, line ends, a label in mixed case, U+FFFD of the text. The
  `platform` suite failed only because the module was missing.
- Timing and lookup: no rounding, offset after correction, Cues that touch, equal
  starts, no Cues, a negative offset, a Cue past the end.
- `same-name.test.ts`: files of another base name or extension.
- Picture size: null before opening, for the `<video>` engine.
- Layer: change of the window and picture size, no known picture size, a panel that
  grows, the order of the layers.
- `subtitle-timing.test.ts`: the seeks. `subtitles.spec.ts`: windows-1252.

Some of these mutations were refused by a safety check of the session and were not
made another way.

## Checks

The task changed code and tests in `src/` and `e2e/`, the specification and two tickets.

| Check | Changed input | Result |
| --- | --- | --- |
| Prettier | all changed files that it formats | clean |
| ESLint | the whole repository | clean |
| dependency-cruiser | `src/` | clean, 198 modules |
| Type checks: core, app, e2e | `src/`, `e2e/` | clean |
| Vitest with coverage, as `gate:test` | `src/` | 1045 of 1045; 99 % statements, 97.03 % branches, thresholds of `core` met |
| Vitest: platform-webkit | the `<video>` engine | 23 of 23 |
| Production build | `src/` | passes |
| Playwright, desktop and mobile | the build, `e2e/` | 107 passed, 39 skipped |

The 39 skipped tests are those of the player in the mobile project, which has none yet.
`gate:test` also ran the `tooling` tests, whose inputs this ticket did not change. This
file and the two tickets changed after these runs.

Left out:

- the type checks of `worker` and `scripts`, because none of their inputs changed;
- the Svelte autofixer, because its server cannot be reached from here;
- CI, which runs after a push.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `svelte-core-bestpractices`,
`playwright-best-practices`, `vitest`, `debugging`.

## Review
- Branch: `feat/mvp`
- Fixed point: `c62c17c`
- Reviewed commit: `e3b7bb7`
- Fix decision: Fix all confirmed findings
- Fix commits: `5ada4fa`
