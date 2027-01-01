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

1. **The way is kept.** Full resolution reached 3.34 times real time with two filter Workers, where D1 asks for 1.5. Watching
   at speed 2 in lowered resolution stopped once, for 0.08 s, while D1 asks for no stops. The user saw that and accepted it.
2. **Codecs: all of the specification except VC-1 and WMV 3.** Both are left out because of their patents. D23 of the
   specification still names them, and its text was not changed. The ticket `kravlab/quinoa#6` already says "less any that the
   user left out in the first ticket".
3. **The licence work is done in `kravlab/quinoa#6`,** together with the decoder (next section).
4. **A VOB of a real disc was not tried.** The user has none at hand.

## What `kravlab/quinoa#6` has to do

These duties are not among its acceptance criteria:

- Add to `LICENSE.md` the exception for the LGPL parts and for relinking.
- Offer the source of exactly that build (16 MB in the prototype) from the same place as the app, and change BUILD-9 so that
  devices do not download it.
- Work through the checklist of the licence research. It is no legal advice.
- Build the decoder without VC-1 and WMV 3. The build of the prototype still holds them.

What the prototype showed for the design:

- Read the file ahead, filter in two Workers of their own, and take one field when the resolution is lowered. With everything
  in one Worker the phone reached only 1.02 times real time.
- Compensate the delay of the encoders, so that sound and picture stay in step. The prototype does not.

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

## Risks and what the reviewer should check

- Whether the documents agree with each other and with the results that they quote.
- Whether ADR 0005 states as decided only what the user decided.
- The speed was measured on one phone with one clip of 24 s. What was not checked is listed in the measurements.
- The patent findings rest partly on summaries of pages that could not be opened. The research marks them.

## Checks

- `prettier --check` on the changed documents: passed.
- Left out: type check, linters, tests and builds, as the branch changes no file that they read. CI was not run on it.

## Suggested skills for the next session

`review-feedback`, `code-quality`, `investigation`, `domain-modeling`.
