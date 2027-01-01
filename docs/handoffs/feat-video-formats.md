# Handoff: can old video be converted while it is watched

- Branch: `feat/video-formats`
- Fixed point: `37f49c8`, the merge of `main` that the work started from
- Specification: issue `kravlab/quinoa#4`. Ticket: issue `kravlab/quinoa#5`
- Decision under test: [ADR 0005](../adr/0005-old-formats-converted-while-playing.md)
- Earlier handoffs: none for this feature

**State: waiting for the measurement on a phone.** Until it is in, D1 is neither met nor missed, and no decision is made.

## Where things are

| Part | Where |
| --- | --- |
| The throwaway prototype | branch `prototype/video-conversion`, commit `2559ec0`, folder `public/prototype/`. Not to be merged |
| The decoder, its sources and its build script | `public/prototype/lib/` and `public/prototype/sources/` of that branch |
| Licence duties and patents | [ffmpeg-licence-and-patents.md](../research/ffmpeg-licence-and-patents.md) |

The test clip is in no branch, by the decision of the user. `public/prototype/clip/make-clip.sh` makes it: 24 s, 720×576,
interlaced, AC-3 5.1.

## Measured on a computer only

Four cores, Chromium, software H.264 and Opus encoders, sound included, playback paused. These numbers say nothing about a
phone.

| Check | Result |
| --- | --- |
| Speed of conversion, full resolution | 7.00× real time (median of three runs) |
| Speed of conversion, half resolution | 8.18× real time (median of three runs) |
| Watched at speed 2 in half resolution | 24 s without a stop, 4 of 596 frames dropped |
| Seeking outside the buffer | 134 to 240 ms, at most one frame off |
| Policy of BUILD-4, without COOP and COEP | works, `crossOriginIsolated` is false |

**Half resolution gains little on an interlaced DVD:** about two thirds of the time goes to deinterlacing and scaling, not to
encoding. Taking one field instead of deinterlacing may be cheaper. It was not tried.

## Problems found and what was decided

- **The CI job `preview` of the prototype is red** (run 53110351625), while `gate` and `android` are green. The preview itself
  is published and passes the browser check. The host answers `/prototype/index.html` with a redirect (307) to `/prototype/`,
  and `scripts/check-origin.ts` allows such a redirect only for the `index.html` at the root. The app has no nested
  `index.html`, so only the prototype is affected. The user decided to leave it red and to record it here.
- **The host adds its own analytics script to the published page.** The policy blocks it, which shows as one violation in the
  browser. `check-origin.ts` does not see it: the page it received was as built. Whether production gets the script too was
  not checked.

## Not tried

- Hardware encoders, heat, and the limit of the media buffer of a phone.
- A VOB of a real disc, with its jumps in the timestamps.
- Sound and picture in step: the delay of the encoders is not compensated.
- Decoding of WMV3, VC-1, E-AC-3, TrueHD, Theora, H.263, WMV1, MPEG-1 and MJPEG with this build.
