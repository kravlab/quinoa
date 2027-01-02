# Video the browser cannot play is converted while it is watched

Chromium opens neither AVI, MPEG-PS (the VOB files of a DVD), MPEG-TS, FLV nor WMV, and has no decoder for MPEG-4 Part 2 (Xvid), MPEG-2, AC-3 or DTS. Such a Video gets a second `PlayerEngine`: an own build of libav.js (FFmpeg as WASM) reads the files in a Worker and hands the result to one `<video>` through Media Source Extensions. A stream that the browser can decode is only repackaged; any other is decoded by libav.js and encoded again with WebCodecs. So there is one clock for picture and sound, and speed, pitch and fullscreen stay the browser's. A file that the browser plays by itself stays with the engine of [ADR 0004](0004-audio-track-by-changed-header.md).

Tried with a throwaway prototype on one Android phone and a generated DVD clip: 3.34 times real time in full resolution, where 1.5 was asked for, and one stop of 0.08 seconds at speed 2 in lowered resolution, which the user accepted. That speed needs the file to be read ahead and the picture to be filtered in Workers of their own; with everything in one Worker it was only 1.02 times. The numbers, the size of the build and what was not checked, a real disc and a whole film among them, are in [the measurements](../research/video-conversion-on-a-phone.md).

VC-1 and WMV 3 are left out of the build, because licences for their patents are still sold and some of these patents are not listed as expired. All other codecs of the specification are included, E-AC-3, DTS and TrueHD too, although no reliable source says that all their patents have expired; see [the research](../research/ffmpeg-licence-and-patents.md). A file whose picture is VC-1 or WMV 3 is refused like any other that Quinoa cannot play.

## Considered Options

- Decoding to a `<canvas>` with Web Audio for the sound: nothing is encoded again, but the clock, buffering and speech at another speed without a changed pitch become Quinoa's work. Not chosen; it was the way out had the phone been too slow.
- Converting the whole file before it is played: smooth on any device, but the user waits first and the copy takes up storage. Not chosen.
- `@libmedia/avplayer`, a ready player with the same decoders: it does not list ASF, the container of WMV. Not chosen.
- Mediabunny for the containers it reads, beside libav.js for the rest: two readers to keep, and it reads neither AVI, MPEG-PS, FLV nor ASF. Not chosen.
- Precaching the decoder with the app: old videos would open offline right after the first visit, but every user would load it. Not chosen.

## Consequences

- libav.js publishes no build with the MPEG codecs, so Quinoa builds and updates its own with Emscripten. A build for VOB files also needs the raw demuxers (`mpegvideo`, `ac3`, `dts` and others) by which FFmpeg recognizes the streams inside.
- FFmpeg is under the LGPL-2.1 or later. So [LICENSE.md](../../LICENSE.md) has an exception: its limits do not cover the LGPL parts, and every recipient may change the app for their own use, relink it with a changed library, and reverse engineer it to debug such changes. The source of exactly that build is served on the same site, linked from About, and is in no cache of the app. The repository holds the three source archives; the text of LGPL 2.1 is not a file of its own, as the build takes it from the FFmpeg archive into `licenses/LGPL-2.1.txt`. The duties are listed in [the research](../research/ffmpeg-licence-and-patents.md), which is no legal advice.
- The decoder, about 2 MB compressed, is not precached but downloaded on request, as the user does not want to load a decoder that he or she may never need. The app asks at the first start and when a file needs it, and Settings downloads or removes it; from then on old videos open offline. A video of which only the sound needs it plays silent meanwhile. A new version of Quinoa with another decoder downloads it by itself on a device that had the earlier one. The service worker so has one cache that only the app fills (BUILD-8), and the decoder and its source are left out of the precache (BUILD-9).
- A device that is too slow gets a picture of a lower resolution first, and then pauses with a Notice. For an interlaced picture, lowering means taking one field. This is not built yet: until then playback waits.
- The bitmap subtitles of a DVD are not shown, as their words cannot be clicked.
