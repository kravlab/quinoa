# 01: Play sound the browser cannot decode: AC-3, E-AC-3 and DTS

Found while the switching of Audio tracks was discussed. Chromium has no
decoder for AC-3, E-AC-3 and DTS, which films in `.mkv` often use. The
switching of Audio tracks shows such a track in its list but does not let the
user choose it. A video whose only Audio track is one of these plays without
sound.

**What to build:** Such an Audio track can be chosen and heard like any other,
also when it is the only one of the video.

**Blocked by:** None

**Status:** moved to GitHub issue #1

## What is known

Measured in Chromium 159 on generated clips:

- `MediaSource.isTypeSupported` is false for `ac-3` and `ec-3` in mp4.
- In a file with an AC-3 and an AAC track, `<video>` plays the AAC track,
  whichever comes first, and reports no error.

Reported by a research subagent from sources and documentation, not run:

- WebCodecs does not decode these codecs either, so a WASM decoder is needed.
- Mediabunny (MPL-2.0) reads the containers and has the extensions
  `@mediabunny/ac3` (AC-3 and E-AC-3) and `@mediabunny/dts`, which wrap FFmpeg
  (LGPL-2.1 or later) as WASM: about 294 kB and 410 kB gzipped.
- Its workers start from `blob:` URLs by default, which the CSP of BUILD-4
  forbids; their files can be served from the own origin instead.
- The decoded sound could be encoded again to Opus (at most two channels in
  WebCodecs) or FLAC and given to one `<video>` through Media Source
  Extensions together with the untouched picture. That keeps one clock, the
  speeds of PLAY-4 and their pitch.

## Open questions

- [ ] Are the patents on AC-3, E-AC-3 and DTS expired where Quinoa is
      offered? Only secondary sources were found.
- [ ] What does the LGPL ask of an app that ships FFmpeg as WASM?
- [ ] Is a decoder precached for offline use (BUILD-7), or loaded when it is
      first needed?
- [ ] Which way does the decoded sound reach the user, and is it a
      `PlayerEngine` of its own (ARCH-11)?
- [ ] Is it fast enough on Android, also at speed 2?
