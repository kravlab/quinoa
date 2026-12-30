# An Audio track is chosen by changing the header of the video in memory

Chromium has `HTMLMediaElement.audioTracks` only behind a flag, so `<video>` cannot be told which Audio track to play, and the MVP specification took a demux and WASM pipeline for the only way. It is not: Chromium plays the first Audio track of the file that it can decode, and in an MP4 only an enabled one. So Quinoa reads the header of the file with its own code, and gives `<video>` a `Blob` that consists of slices of the picked file and a changed copy of the header: in MKV and WebM the chosen track comes first, in MP4 and MOV only the chosen one is enabled. The file on disk is never changed, `<video>` stays the only engine, and speed, pitch, seeking and sync stay the browser's.

Tried in Chromium 159 with generated H.264/AAC MP4 and MKV and VP8/Opus WebM clips of up to 100 MB: the chosen track was heard, at the same position, within about 40 to 70 ms. It was not tried on Android, in branded Chrome or with real films.

## Considered Options

- A second engine that puts the picture and the chosen track together again for Media Source Extensions: it could also play decoded AC-3 and DTS, but buffering, seeking and memory quotas become Quinoa's work. Not chosen; it is still open for those codecs, see `.scratch/unsupported-audio-codecs/issues/01-decode-ac3-eac3-dts.md`.
- A muted `<video>` for the picture and a second element or Web Audio for the sound: two clocks that have to be kept together at every seek, stall and change of speed. Not chosen.
- Hiding the other tracks in the header instead of moving the chosen one: tried, and in MKV and WebM seeking broke or the sound was lost. Not chosen.
- A demuxer library such as Mediabunny for the list of tracks: the header has to be read by Quinoa anyway to change it, and two readers would have to agree on the tracks. Not chosen.

## Consequences

- Every change of the Audio track loads the file again in the `<video>` element.
- It relies on how Chromium picks a track, which no standard promises, so a browser test has to hold it. Another browser, such as Safari on iOS, needs its own check.
- An Audio track that the browser cannot decode cannot be played this way.
