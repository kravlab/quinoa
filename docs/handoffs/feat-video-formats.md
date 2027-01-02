# Handoff: can old video be converted while it is watched

- Branch: `feat/video-formats`
- Fixed point: `37f49c8`, the merge of `main` that the work started from
- Specification: issue `kravlab/quinoa#4`. Ticket: issue `kravlab/quinoa#5`
- Decision under test: [ADR 0005](../adr/0005-old-formats-converted-while-playing.md)
- Earlier handoffs: none for this feature

**State: answered.** The way of ADR 0005 is kept. The branch holds documents only, no code.

## Where things are

| Part | Where |
| --- | --- |
| The measurements on the phone | [video-conversion-on-a-phone.md](../research/video-conversion-on-a-phone.md) |
| Licence duties and patents | [ffmpeg-licence-and-patents.md](../research/ffmpeg-licence-and-patents.md) |
| The throwaway prototype | branch `prototype/video-conversion`, commit `7d10cf1`, folder `public/prototype/`. Not to be merged |
| The decoder, its sources and its build script | `public/prototype/lib/` and `public/prototype/sources/` of that branch |

The test clip is in no branch, by the decision of the user. `public/prototype/clip/make-clip.sh` makes it: 24 s, 720×576,
interlaced, AC-3 5.1.

## Decisions of the user

1. **The way is kept.** In full resolution the phone is faster than D1 asks for. Watching at speed 2 in lowered resolution
   stopped once, while D1 asks for no stops; the user saw that and accepted it. The numbers are in
   [the measurements](../research/video-conversion-on-a-phone.md).
2. **Codecs: all of the specification except VC-1 and WMV 3.** Both are left out because of their patents. D23 of the
   specification still names them, and its text was not changed. The ticket `kravlab/quinoa#6` already says "less any that the
   user left out in the first ticket".
3. **The licence work is done in `kravlab/quinoa#6`,** together with the decoder (next section).
4. **A VOB of a real disc was not tried.** None was available.

## What `kravlab/quinoa#6` has to do

These duties are not among its acceptance criteria:

- Add to `LICENSE.md` the exception for the LGPL parts, and the permission to change the app for one's own use, to relink
  it with a changed library and to reverse engineer it to debug such changes.
- Offer the source of exactly that build. The research recommends the same place as the app (section 6d of the LGPL); the
  user has not chosen a way yet. Every device downloads an archive in the build output unless BUILD-9 is changed, so both
  are decided together.
- Work through the checklist of the licence research. It is no legal advice.
- Build the decoder without VC-1 and WMV 3. The build of the prototype still holds them.

What the prototype showed for the design:

- Keep the three changes that made the third version fast, listed under "What made the difference" in the measurements.
  With everything in one Worker the phone was too slow.
- Compensate the delay of the encoders, so that sound and picture stay in step. The prototype does not.

## What this changes in the specification

The text of `kravlab/quinoa#4` was not changed. Where it differs from the results, these hold:

- **D1** is answered. Its second part was accepted with one stop.
- **D23** holds without VC-1 and WMV 3.
- **D29**: VC-1 and WMV 3 are not covered by any clip, as they are left out of the build. A file whose picture is in one of
  them is refused (D27).
- **D33**: the licence duties are known and go to `kravlab/quinoa#6`. What is still open on the patents is listed in the
  research.
- **"Build and delivery"** says that BUILD-9 stays without exceptions and that the trial build takes about 1.5 MB gzipped.
  Whether BUILD-9 can stay depends on how the source is offered. The build of the prototype is larger; its size is in the
  measurements.
- **D22** does not name BUILD-9 among the rules to bring up to date. It joins them if the rule is changed.

## Measured on a computer only

The first version of the prototype, commit `2559ec0`. Seeking outside the buffer took 134 to 240 ms and was at most one
frame off. Everything worked without COOP and COEP, with the policy of BUILD-4 in force. In the third version the pictures
converted with one and with two filter Workers are identical.

## Problems found and what was decided

- **The CI job `preview` of the prototype is red** (runs 53110351625 and 53179554465), while `gate` and `android` are green.
  The preview itself is published and works in the browser. The host answers `/prototype/index.html` with a redirect (307) to
  `/prototype/`, and `scripts/check-origin.ts` allows such a redirect only for the `index.html` at the root. The app has no
  nested `index.html`, so only the prototype is affected. The user decided to leave it red and to record it here.
- **The host adds its own analytics script to the published pages.** `check-origin.ts` does not see it. The handoff of the
  branch `chore/remove-csp` says what to do about it.
- **ADR 0005 no longer gives the CSP as a reason against `@libmedia/avplayer`.** The user ordered the policy of BUILD-4
  removed, which is done on the branch `chore/remove-csp`. That branch is not merged yet, so the policy is still in force
  here. The reason that is left is that the player does not list ASF.

## Risks and what the reviewer should check

- Whether the documents agree with each other and with the results that they quote.
- Whether ADR 0005 states as decided only what the user decided.
- The speed was measured on one phone with one clip of 24 s. What was not checked is listed in the measurements.
- The patent findings rest partly on summaries of pages that could not be opened. The research marks them.

## Checks

- No check reads the changed documents: `.prettierignore` leaves out `*.md` and `docs/`, and no test reads them.
- Left out: type check, linters, tests and builds, as the branch changes no file that they read. CI was not run on it.

## Suggested skills for the next session

`review-feedback`, `code-quality`, `investigation`, `domain-modeling`.

## Review

- Branch: `feat/video-formats`
- Fixed point: `37f49c8`
- Reviewed commit: `5041f86`
- Fix decision: Fix all confirmed findings
- Fix commits: `23831fe`

Of 15 findings, 8 on standards and 7 on the specification, 14 were confirmed and fixed. One was rejected as erroneous:
"clip" and "film" do not break the glossary here, as they name a test file and a feature film, not a Video.

The results measured on the phone and the external sources of the research were not checked again. No check ran on the
fixes, as none reads these documents.

# Handoff: play old video files

- Branch: `feat/video-formats`
- Fixed point: `30eae79`, the last commit of `kravlab/quinoa#5`
- Specification: issue `kravlab/quinoa#4`. Ticket: issue `kravlab/quinoa#6`
- Decision: [ADR 0005](../adr/0005-old-formats-converted-while-playing.md)

**State: implemented, checked and reviewed.**

## Where the parts are

| Part | Where |
| --- | --- |
| Conversion in the Workers | `src/platform/worker/conversion/` |
| Engine that plays what is converted | `src/platform/converting-engine.ts`, `converted-media.ts`, `track-feed.ts` |
| Choice between the browser and the conversion | `src/platform/browser-or-conversion-engine.ts` |
| The decoder, its sources and its build script | `src/platform/worker/conversion/libav/`, `public/decoder-source/` |
| Clips and the script that makes them | `tests/fixtures/video/old/`, `scripts/old-video-fixtures.ts` |

## What the user decided

1. **The decoder is not precached,** which departs from the ticket. It is downloaded on request: the app asks at the first
   start, asks again when the first old file is opened without it, and has a row in Settings to download or remove it. A new
   version downloads by itself when the old one was there. Nothing is offered on a device that cannot convert.
2. **When only the sound needs the decoder,** the video plays silent, with a Notice that offers the download. After the
   download it goes on from the same place.
3. **The source of the decoder** is on the site of the app, linked from About, and is not in the offline cache (BUILD-9).
4. **The text of LGPL 2.1 must not be in the repository.** The build takes it out of the FFmpeg archive.
5. **The Audio track part of the engine contract** on the new formats stays with `kravlab/quinoa#7`.
6. **MS MPEG-4 v1, WMA Pro and WMA Lossless** stay in the decoder without a clip and are listed as untested. VC-1 and WMV 3
   are not in the decoder. AAC in LATM was added, with a clip.
7. **Interlaced H.264 keeps its stripes** where the browser plays it. PLAY-29 says so, and `kravlab/quinoa#16` is its ticket.
8. **The built frontend of the decoder carries `/* @vite-ignore */`,** which `build.sh` puts there, as Vite warned in the
   test run.

## What went wrong and how it was solved

- **A jump in the timestamps of a file made the sound filter write gigabytes of silence.** Sound now waits in
  `waiting-sound.ts` and is handed out about 31 s ahead.
- **Opening and seeking in long files was slow or held too much.** The file is read in parts through `reader-device.ts`.
- **A move back to 0 could show a later picture,** at most 1 s off. It was seen as a test that failed now and then. Chrome
  takes a buffer that starts within the first second for the beginning of the file (`ShouldSeekToStartOfBuffered` in
  Chromium's `source_buffer_stream.cc`). The conversion now starts at 0 there. Under the same load 12 of 80 runs hung before
  and none of 120 after.
- **MP3 was silent for up to 0.17 s after every seek when it was only repackaged.** Chromium takes it without a container, as
  `audio/mpeg`, and decodes from the very frame asked for, while the sound of a frame begins in those before it. Now
  `mp3-reservoir.ts` brings each frame together with all of its sound, and `mp3-packer.ts` gives it the length that it needs.
  The sound itself stays as it is in the file.
- **The beginning of an MKV was lost when its sound started later than its H.264 picture.** FFmpeg does not count pictures
  without a time of decoding for the start of a file. `file-input.ts` does now.
- **Prettier and ESLint read the `.ts` transport streams as TypeScript.** Both leave out `tests/fixtures/video/` now.

## What is left and what the reviewer should look at

Not built or not complete:

- A lower resolution on a slow device, and the switch between Audio tracks (`kravlab/quinoa#7`).
- HEVC in TS, ProRes, Cinepak, Indeo, DV and RealVideo offer the download, and the file is refused after it.
- A failed conversion that falls back to silent playback leaves nothing in the log.
- The state of the decoder is not kept in step between tabs. A file opened while that state is still being read gets no
  Notice. Files of an old decoder may stay if the tab closes during an update.

Known limits of playback:

- Loud 5.1 sound may clip when it is mixed down.
- A cut-off AVI, and a TS or PS with garbage in it, tell a wrong or no duration. A TS with 150 MB of garbage takes about 40 s
  to open.
- Timestamps that jump back make the duration too short until that place is read.
- Without an index the first seek reads up to its target and cannot be interrupted.
- An MKV with a hole of more than 8 MB ends there. Holes in repackaged AC-3, E-AC-3 and FLAC get no silence.
- MP3 is silent for a few frames where a file goes on after a hole or a damage, as they need what was before it.
- Sound that is much longer than the picture is converted to its end at once: `kravlab/quinoa#17`.
- A cover that is stored in an ASF as an ordinary stream is not told from a film. A real film in the file still comes first.
- Sound alone that comes back more than 5 s after the last picture is cut.
- A group of pictures larger than the buffer of the browser cannot play.
- When the buffer is full, its start may still be cut to a time within the first second, where a move back to 0 would show a
  later picture. This was read from the code; no test covers it.
- A change of the picture's shape in the middle of a file keeps the first shape.

Not tried:

- The speed on a phone with the finished engine, files over 1 GB and OpenDML AVI.
- The Android smoke test, which was only type checked.
- Repackaging HEVC, AV1, VP8, VP9, Opus, FLAC and AC-3, and the path that encodes AAC.
- MP3 of 320 kbit/s in a browser. Frames that hold more sound than the longest one can are tested with made-up content only.
- Whether the host serves `emfiberthreads-1.3.tar.gz` as it is. The local preview calls it gzip-encoded, so the browser
  unpacks it. The release checklist has a step that downloads it.
- Whether the CI runner has `tar` and `xz`, which the build now needs.
- An update to a decoder that did change; the test covers one that did not.

One early run on a long AVI hung after about 930 s. It was not seen again and its cause is unknown.

Seen in the interface: the focus is lost after "Download" is pressed with the keyboard in the empty area, the Notice of a file
with a long name covers buttons on a phone, and the empty area scrolls on a low screen.

Tests that were not seen failing first:

- Four early core tests, and the tests of repackaging for trimming, no index and a changed shape.
- The choice of the engine: "left to the browser" and closing during the first try.
- E2E: silence in the MKV, the list of own-origin requests, the list of links in About.
- Long files: an AVI with an index, the end with its last picture, going on with a full buffer, the lower limit behind, and
  `converting-engine.many-seeks.test.ts`, whose quick seeks do not guard against stale replies.
- Holes: "shows and plays what is behind it".

## Which checks ran

| Check | Changed input it covers | Result |
| --- | --- | --- |
| `gate:lint`, `gate:depcruise`, all five `gate:typecheck:*` | sources, tests, scripts | clean |
| `gate:format` | the same | clean, apart from a nested worktree that is not part of the work |
| `gate:test` | sources, clips, decoder | 5493 passed, 3 skipped; functions of `src/core` covered at 100 % |
| `gate:test-webkit` | `src/platform` | 297 passed |
| `gate:build` | the app, the licence plugin | no warning |
| `gate:e2e` | the production build | 309 passed, 23 skipped |
| `build.sh` in a copy | the decoder | the same bytes as the committed files |

The full test runs came before the change of the seek to the first second. After it the tests of the engine, the decoder and
the build tools ran again, as did the type check of the app, the build and the whole of E2E.

Left out: the Android smoke test, as no device was there, and CI, which runs only on a push to `main`.

## Skills for the next session

`review-feedback`, `code-quality`, `investigation`, `tdd`, `debugging`, `vitest`, `svelte-core-bestpractices`.

## Review

- Branch: `feat/video-formats`
- Fixed point: `30eae79`
- Reviewed commit: `6d89bb4`
- Fix decision: Fix all confirmed findings
- Fix commits: `08ad3f0`

All 15 findings were confirmed, 10 on standards and 5 on the specification. 14 were fixed. The user chose an issue for the
last one, sound that is much longer than the picture: `kravlab/quinoa#17`. The same commit fixes two defects that the work on
the findings showed: the lost beginning of an MKV whose sound starts late, and an end-to-end test that could press the wrong
"Download".

Checks on the fixes: lint, dependency rules and all type checks are clean. `gate:test` passed 5817 and skipped 15,
`gate:test-webkit` passed 297, the build passed, and E2E passed 309 and skipped 23. Under load the corrected end-to-end test
passed 40 of 40 runs, where 2 of 40 had failed before. No second review was made, and CI did not run, as it runs only on a
push to `main`.
