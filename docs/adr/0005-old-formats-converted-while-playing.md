# Video the browser cannot play is converted while it is watched

Chromium opens neither AVI, MPEG-PS (the VOB files of a DVD), MPEG-TS, FLV nor WMV, and has no decoder for MPEG-4 Part 2 (Xvid), MPEG-2, AC-3 or DTS. Such a Video gets a second `PlayerEngine`: an own build of libav.js (FFmpeg as WASM) reads the files in a Worker and hands the result to one `<video>` through Media Source Extensions. A stream that the browser can decode is only repackaged; any other is decoded by libav.js and encoded again with WebCodecs. So there is one clock for picture and sound, and speed, pitch and fullscreen stay the browser's. A file that the browser plays by itself stays with the engine of [ADR 0004](0004-audio-track-by-changed-header.md).

Measured on an Android phone with a generated DVD clip of 720×576, interlaced, with AC-3 sound: 3.34 times real time in full resolution and 4.35 times in lowered resolution. Watched at speed 2 in lowered resolution, it stopped once, for 0.08 seconds. The user accepted that and kept the way. The first version of the prototype did everything in one Worker and reached only 1.02 times, so the speed rests on three things: the file is read ahead, deinterlacing and scaling run in two Workers of their own, and a lowered picture takes one field instead of being deinterlaced. The numbers and what was not checked, a real disc and a whole film among them, are in [the measurements](../research/video-conversion-on-a-phone.md). The build of the prototype takes about 2.0 MB gzipped.

VC-1 and WMV 3 are left out of the build, because licences for their patents are still sold and some of these patents are not listed as expired. All other codecs of the specification are included, E-AC-3, DTS and TrueHD too, although no reliable source says that all their patents have expired; see [the research](../research/ffmpeg-licence-and-patents.md). A file whose picture is VC-1 or WMV 3 is refused like any other that Quinoa cannot play.

## Considered Options

- Decoding to a `<canvas>` with Web Audio for the sound: nothing is encoded again, but the clock, buffering and speech at another speed without a changed pitch become Quinoa's work. Not chosen; it was the way out had the phone been too slow.
- Converting the whole file before it is played: smooth on any device, but the user waits first and the copy takes up storage. Not chosen.
- `@libmedia/avplayer`, a ready player with the same decoders: it does not list ASF, the container of WMV. Not chosen.
- Mediabunny for the containers it reads, beside libav.js for the rest: two readers to keep, and it reads neither AVI, MPEG-PS, FLV nor ASF. Not chosen.

## Consequences

- libav.js publishes no build with the MPEG codecs, so Quinoa builds and updates its own with Emscripten. A build for VOB files also needs the raw demuxers (`mpegvideo`, `ac3`, `dts` and others) by which FFmpeg recognizes the streams inside.
- FFmpeg is under the LGPL-2.1 or later. Before the decoder enters the app, `LICENSE.md` must let anyone change and relink the LGPL parts, and the source of exactly that build must be offered from the same place as the app, without every device downloading it, which BUILD-9 would cause today. The full list is in [the research](../research/ffmpeg-licence-and-patents.md), which is no legal advice.
- The decoder is precached with the app, so that old videos open offline too (BUILD-7), at the price of a larger first visit for everybody.
- A device that is too slow gets a picture of a lower resolution first, and then pauses with a Notice. For an interlaced picture, lowering means taking one field.
- The bitmap subtitles of a DVD are not shown, as their words cannot be clicked.
