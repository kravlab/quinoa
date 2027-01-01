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
