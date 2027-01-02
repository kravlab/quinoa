# Source of the video decoder

The corresponding source of exactly the decoder that this app ships: a build of
[libav.js](https://github.com/Yahweasel/libav.js) 6.11.9.0.2, variant `quinoa`,
with [FFmpeg](https://ffmpeg.org) 9.0.2 under the GNU Lesser General Public
License 2.1 or later. The licence texts are in the `licenses` folder of this
site.

| File | What it is |
| --- | --- |
| `ffmpeg-9.0.2.tar.xz` | The FFmpeg release, unmodified |
| `libav.js-6.11.9.0.2.tar.xz` | libav.js with its FFmpeg patches, unmodified |
| `emfiberthreads-1.3.tar.gz` | Threads made of fibers, unmodified |
| `fragments.json` | The parts of FFmpeg and libav.js that are built |
| `build.sh` | The build, with the checksums of the archives |
| `changes.diff` | The FFmpeg tarball against the tree that was compiled |

## Rebuild

You need Emscripten **6.0.5** (install and activate it with
[emsdk](https://github.com/emscripten-core/emsdk)), Node.js, pnpm, make, m4,
patch, diff and xz. pnpm downloads the two packages that libav.js uses to write
its JavaScript.

```sh
source /path/to/emsdk/emsdk_env.sh
./build.sh out
```

`out` receives `libav-6.11.9.0.2-quinoa.mjs`,
`libav-6.11.9.0.2-quinoa.wasm.mjs` and `libav-6.11.9.0.2-quinoa.wasm.wasm`,
and `changes.diff` is written again. Give a second directory, missing or empty,
to keep the build tree: `./build.sh out work`.

To change FFmpeg itself, add your patch to `patches/ffmpeg` of libav.js and
name it in `patches/ffmpeg/series9`, pack libav.js again, and put the new
checksum into `build.sh`.

## Replace the decoder in a copy of the app

1. Take the source of the app and copy your three files over those in
   `src/platform/worker/conversion/libav/`, under the same names.
2. Build the app again (`pnpm install`, then `pnpm exec vite build`). This also
   gives the files new names and writes the service worker anew; without that,
   devices keep the old decoder.
3. Serve `dist/` from your own origin.

The app needs no other change while the new decoder keeps the interface of
libav.js. You may modify the app for your own use, relink it with a changed
decoder, and reverse engineer it to debug such changes.

## FFmpeg configure line

As FFmpeg recorded it in this build. It has neither `--enable-gpl` nor
`--enable-nonfree`. The build also passes the include and library directories
of emfiberthreads, which differ between machines.

```text
--prefix=/opt/ffmpeg --target-os=none --enable-cross-compile
--disable-x86asm --disable-inline-asm --disable-runtime-cpudetect
--cc=emcc --cxx=em++ --ranlib=emranlib --disable-doc --disable-stripping
--disable-programs --disable-ffplay --disable-ffprobe --disable-network
--disable-iconv --disable-xlib --disable-sdl2 --disable-zlib
--disable-everything --disable-swscale --disable-swresample
--enable-pthreads --arch=emscripten --optflags=-O3
--enable-protocol=data --enable-protocol=file
--enable-swresample --enable-filter=aresample
--enable-swscale --enable-filter=scale
--enable-filter=acompressor --enable-filter=adeclick
--enable-filter=adeclip --enable-filter=aecho --enable-filter=afade
--enable-filter=aformat --enable-filter=agate --enable-filter=alimiter
--enable-filter=amix --enable-filter=apad --enable-filter=asettb
--enable-filter=asplit --enable-filter=atempo --enable-filter=atrim
--enable-filter=bandpass --enable-filter=bandreject
--enable-filter=dynaudnorm --enable-filter=equalizer
--enable-filter=loudnorm --enable-filter=pan --enable-filter=amix
--enable-filter=volume --enable-filter=anull
--enable-demuxer=avi --enable-demuxer=mpegps --enable-demuxer=mpegts
--enable-demuxer=flv --enable-demuxer=asf --enable-demuxer=matroska
--enable-demuxer=mov --enable-demuxer=ogg --enable-demuxer=mpegvideo
--enable-demuxer=ac3 --enable-demuxer=eac3 --enable-demuxer=dts
--enable-demuxer=truehd --enable-demuxer=mp3 --enable-demuxer=m4v
--enable-demuxer=h264 --enable-demuxer=hevc --enable-demuxer=aac
--enable-decoder=mpeg1video --enable-decoder=mpeg2video
--enable-decoder=mpeg4 --enable-decoder=msmpeg4v1
--enable-decoder=msmpeg4v2 --enable-decoder=msmpeg4v3
--enable-decoder=h263 --enable-decoder=h263p --enable-decoder=h263i
--enable-decoder=flv --enable-decoder=theora --enable-decoder=wmv1
--enable-decoder=wmv2 --enable-decoder=mjpeg --enable-decoder=ac3
--enable-decoder=eac3 --enable-decoder=dca --enable-decoder=truehd
--enable-decoder=mlp --enable-decoder=mp2 --enable-decoder=mp3
--enable-decoder=wmav1 --enable-decoder=wmav2 --enable-decoder=wmapro
--enable-decoder=wmalossless --enable-decoder=wmavoice
--enable-decoder=pcm_dvd --enable-decoder=pcm_bluray
--enable-decoder=pcm_s16le --enable-decoder=pcm_s16be
--enable-decoder=pcm_u8 --enable-decoder=pcm_s24le
--enable-decoder=pcm_s32le --enable-decoder=pcm_f32le
--enable-decoder=pcm_alaw --enable-decoder=pcm_mulaw
--enable-decoder=adpcm_ms --enable-decoder=adpcm_ima_wav
--enable-decoder=adpcm_ima_qt --enable-decoder=adpcm_swf
--enable-decoder=adpcm_yamaha --enable-decoder=adpcm_g726
--enable-decoder=aac --enable-decoder=aac_latm
--enable-parser=mpegvideo --enable-parser=mpeg4video
--enable-parser=h263 --enable-parser=h264 --enable-parser=hevc
--enable-parser=mjpeg --enable-parser=vp3 --enable-parser=ac3
--enable-parser=dca --enable-parser=mlp --enable-parser=mpegaudio
--enable-parser=aac --enable-parser=aac_latm
--enable-bsf=h264_mp4toannexb --enable-bsf=hevc_mp4toannexb
--enable-bsf=aac_adtstoasc --enable-bsf=extract_extradata
--enable-bsf=mpeg4_unpack_bframes --enable-filter=aresample
--enable-filter=aformat --enable-filter=pan --enable-filter=yadif
--enable-filter=bwdif --enable-filter=scale --enable-filter=format
--enable-muxer=avif --enable-muxer=f4v --enable-muxer=ipod
--enable-muxer=ismv --enable-muxer=mov --enable-muxer=mp4
--enable-muxer=tg2 --enable-muxer=tgp --enable-muxer=matroska
--enable-muxer=webm --enable-bsf=vp9_superframe
--enable-bsf=av1_metadata --enable-parser=vp8 --enable-parser=vp9
--enable-parser=av1 --enable-parser=opus
```
