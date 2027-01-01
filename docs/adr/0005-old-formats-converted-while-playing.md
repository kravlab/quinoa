# Video the browser cannot play is converted while it is watched

Chromium opens neither AVI, MPEG-PS (the VOB files of a DVD), MPEG-TS, FLV nor WMV, and has no decoder for MPEG-4 Part 2 (Xvid), MPEG-2, AC-3 or DTS. Such a Video gets a second `PlayerEngine`: an own build of libav.js (FFmpeg as WASM) reads the files in a Worker and hands the result to one `<video>` through Media Source Extensions. A stream that the browser can decode is only repackaged; any other is decoded by libav.js and encoded again with WebCodecs. So there is one clock for picture and sound, and speed, pitch and fullscreen stay the browser's. A file that the browser plays by itself stays with the engine of [ADR 0004](0004-audio-track-by-changed-header.md).

Tried in Chromium 159 on a desktop-class machine with generated clips of 12 seconds, picture only, decoded and encoded again to H.264 under the CSP of BUILD-4: about 9 times real time for a DVD picture of 720×576, 11 and 6 times for Xvid in AVI at 640×480 and 1280×720, and 4 times for MPEG-2 at 1920×1080. The build with all chosen formats takes about 1.5 MB gzipped. Not tried: a phone, real films, the sound, seeking, and feeding Media Source Extensions. A phone comes first, since the whole decision rests on speed.

## Considered Options

- Decoding to a `<canvas>` with Web Audio for the sound: nothing is encoded again, but the clock, buffering and speech at another speed without a changed pitch become Quinoa's work. Not chosen; it is the way out if phones are too slow.
- Converting the whole file before it is played: smooth on any device, but the user waits first and the copy takes up storage. Not chosen.
- `@libmedia/avplayer`, a ready player with the same decoders: it starts Workers from `blob:` URLs, which the CSP forbids, and does not list ASF, the container of WMV. Not chosen.
- Mediabunny for the containers it reads, beside libav.js for the rest: two readers to keep, and it reads neither AVI, MPEG-PS, FLV nor ASF. Not chosen.

## Consequences

- libav.js publishes no build with the MPEG codecs, so Quinoa builds and updates its own with Emscripten. A build for VOB files also needs the raw demuxers (`mpegvideo`, `ac3`, `dts` and others) by which FFmpeg recognizes the streams inside.
- FFmpeg is under the LGPL-2.1 or later; what that asks of an app that ships it as WASM has to be settled before a release. So do the patents on AC-3, DTS and VC-1, for which no reliable source on their expiry was found.
- The decoder is precached with the app, so that old videos open offline too (BUILD-7), at the price of a larger first visit for everybody.
- A device that is too slow gets a picture of a lower resolution first, and then pauses with a Notice.
- The bitmap subtitles of a DVD are not shown, as their words cannot be clicked.
