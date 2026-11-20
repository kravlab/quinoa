# Video playback options for Kotlin Multiplatform on Linux desktop and Android

Type: research
Status: resolved

## Question

Which video playback engines can a Kotlin Multiplatform (Compose Multiplatform) app use on Linux desktop and Android (for example libmpv, libVLC/vlcj, GStreamer, Media3/ExoPlayer)? For each: coverage of common containers and codecs, embedded subtitle tracks, playback speed control, frame-accurate seeking, integration with Compose (embedding the video surface and drawing a custom clickable subtitle layer above it), maturity of Kotlin/JVM bindings, licensing, and packaging cost. Cite primary sources.

## Research

Findings: branch `research/kmp-video-playback` (commit `e05993c`), file `.scratch/mvp/research/kmp-video-playback.md`. Throwaway branch, never merged.

## Answer

No single engine fits both targets with a clickable Compose subtitle layer out of the box. Two realistic shapes: libVLC on both (vlcj on desktop, libvlc-android on Android), or an `expect`/`actual` player interface with Media3 on Android and libVLC/vlcj or libmpv on desktop. Detail, comparison table, and primary sources: the findings file linked under Research.

- Media3/ExoPlayer: Android only. First-party Compose `PlayerSurface`, `setPlaybackSpeed`, `SeekParameters.EXACT`, embedded text tracks and current cues exposed to the app. Codecs are the device's decoders; the FFmpeg extension is audio only and self-built, so device-unsupported video codecs cannot be added. Apache-2.0.
- libVLC: the only engine with maintained bindings on both targets. Broad formats, rate control, precise seek and frame step, embedded subtitle track selection, but no API found to read the current cue text of an embedded track. Desktop needs the vlcj callback path (CPU frame copies into a Skia image) to put a Compose layer over the video. vlcj is GPLv3 or commercial; libVLC is LGPLv2+. vlcj 5 / libVLC 4 are pre-release, so desktop and Android may run different libVLC majors. Desktop packaging must bundle libVLC with plugins or depend on the system VLC.
- libmpv: the strongest feature fit (exact seek, frame step, `speed`, two subtitle tracks, and `sub-text` / `secondary-sub-text` hand the app the text of embedded text tracks), but no official JVM or Android binding: a custom JNA/JNI layer is needed, and on Android libmpv plus FFmpeg must be built with the NDK. Desktop rendering into Compose needs the slow software renderer or OpenGL readback. GPLv2+, or LGPLv2.1+ with `-Dgpl=false`.
- GStreamer: LGPL core with plugin-dependent coverage; the JVM binding gst1-java-core is desktop only with its last release in 2021, Android needs C plus JNI, and there is no Compose path. Weakest option.

Constraint for every desktop engine: on Linux, Compose cannot draw over a `SwingPanel` (interop blending is experimental and lists only Metal and Direct3D), so the engine must hand decoded frames to Compose. JetBrains removed its experimental VideoPlayer component.

Open uncertainties (listed in the findings): Linux performance of CPU frame copy into Compose at 1080p/4K (needs a prototype), whether Skiko can consume a foreign OpenGL texture, libVLC cue text access in 3.x, how common device-unsupported codecs are for Media3, overlay behaviour of libVLC's native view under Compose on Android, and the licensing combination (vlcj GPLv3 or commercial, mpv GPL or LGPL build, FFmpeg build flags, patents).
