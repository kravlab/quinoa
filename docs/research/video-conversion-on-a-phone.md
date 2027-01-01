# Video conversion while watching, measured on a phone

Measurements for [ADR 0005](../adr/0005-old-formats-converted-while-playing.md), taken on 2027-01-01 with the throwaway
prototype of issue `kravlab/quinoa#5` (branch `prototype/video-conversion`, folder `public/prototype/`).

## Question and answer

D1 of the specification (issue `kravlab/quinoa#4`) keeps the way when a DVD picture of 720×576 with AC-3 sound is converted
on the phone at 1.5 times real time or faster in full resolution, and can be watched at speed 2 without stops once the
resolution is lowered.

| Part of D1 | First version | Third version |
| --- | --- | --- |
| Full resolution, at least 1.5× | 1.02×, not met | 1.92× with one filter Worker, 3.34× with two, met |
| Speed 2 in lowered resolution, no stops | 6 stops, 9.43 s in all, not met | 1 stop of 0.08 s, 1 of 599 frames dropped |

Read to the letter, the second part is not met, because of that one stop. The user saw the number and accepted it: **the way
is kept.** When the stop happened and what caused it is not known, as the report does not say.

## How it was measured

- Clip: generated, 24 s, 18.2 MB, MPEG-2 720×576 at 25 pictures a second, interlaced, AC-3 with 6 channels. It is in no
  branch; `public/prototype/clip/make-clip.sh` makes it.
- Device: one Android phone with Chrome. The page was not cross-origin isolated.
- Output: H.264 `avc1.640028` from the encoder asked for with `prefer-hardware`, and AAC `mp4a.40.2`. No encoder was refused.
- Speed: the whole clip with its sound is converted while playback is paused, three runs of each kind. The median counts.
- Watch test: the clip is played from the start to the end at speed 2 in lowered resolution.

## Results

| Version | Conversion | Runs | Median |
| --- | --- | --- | --- |
| First | Full resolution | 1.03×, 1.02×, 1.01× | 1.02× |
| First | Half resolution | 1.07×, 1.08×, 1.08× | 1.08× |
| Third | Full resolution, one filter Worker | 1.88×, 1.92×, 1.94× | 1.92× |
| Third | Full resolution, two filter Workers | 3.39×, 3.30×, 3.34× | 3.34× |
| Third | Lowered: one field, 720×288 | 4.61×, 4.23×, 4.35× | 4.35× |

| Watch test at speed 2 | First version | Third version |
| --- | --- | --- |
| 24.0 s played in | 22.1 s | 12.4 s |
| Started after | 1.11 s | 0.46 s |
| Stops | 6, 9.43 s in all | 1, 0.08 s |
| Dropped frames | 17 of 599 | 1 of 599 |

## What made the difference

In the first version one Worker did everything in turn. Reading the file took 30 to 33 % of the time and deinterlacing with
scaling 45 to 48 %, while encoding took 2 %. So lowering the resolution gained almost nothing. The third version changes
three things:

1. **Reading ahead.** The file is read in blocks of 2 MB, at most two ahead of the current one; five blocks are kept in
   all. Waiting for it fell to 2 to 6 %.
2. **Filters in Workers of their own.** Deinterlacing and scaling run beside decoding. The second filter Worker made the
   conversion 1.7 times faster.
3. **One field instead of deinterlacing when lowered.** The lowered picture needs no filter at all. Decoding the picture is
   then the largest share, 64 to 65 %.

With one filter Worker that Worker is the limit (busy 95 to 96 %). With two, both are still busy 90 to 93 %, but decoding
already takes 53 to 54 % of the time of the first Worker. More than two were not tried.

Pictures converted with one and with two filter Workers were compared on a computer and are identical.

## Size of the build

The decoder of the prototype, the three files of `public/prototype/lib/`, takes 2.06 MB after `gzip -9`, of which the
`.wasm` is 1.99 MB. It still holds VC-1 and WMV 3. The source archives of FFmpeg, libav.js and emfiberthreads in
`public/prototype/sources/` take 16.4 MB.

## Not checked

- A VOB of a real disc, with its jumps in the timestamps. None was available.
- Seeking on the phone. It was measured on a computer only, see [the handoff](../handoffs/feat-video-formats.md).
- Other phones, slower ones above all.
- A whole film: heat, battery and the limit of the media buffer. The clip lasts 24 s.
- Speed 2 in full resolution on the phone.
- Other codecs and picture sizes on the phone.
- Sound and picture in step on the phone. The prototype does not compensate the delay of the encoders, and no verdict of the
  user is recorded.
- How the lowered picture looks on the phone. No verdict of the user is recorded.
