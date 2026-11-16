# Semantics of subtitle fps and offset for SRT

Type: grilling
Status: resolved

## Question

What exactly do the subtitle fps and offset settings do for an SRT file in the MVP? Decide: what the fps setting changes for a time-based format such as SRT (for example rescaling timings from a source frame rate to a target one) and which values the user picks from; the offset's unit, step and sign convention; the order in which fps and offset apply; whether the values are kept per file and per subtitle track; how the user changes them during playback.

## Answer

Each Subtitle track has its own Frame rate correction (a source/target frame rate pair that rescales Cue times) and its own Subtitle offset (a shift in milliseconds applied after it). Decided in a grilling session:

- Frame rate correction: SRT times are already in milliseconds, so the fps setting only rescales them. It is a pair: the frame rate the subtitles were made for (source) and the frame rate of the video (target). Every Cue start and end time is multiplied by source / target (subtitles made for a 25 fps release on a 23.976 fps video: × 25 / 23.976).
- Values: the user picks both rates by hand from a fixed list: 23.976, 24, 25, 29.97, 30, 50, 59.94, 60. 23.976, 29.97 and 59.94 are computed exactly as 24000/1001, 30000/1001 and 60000/1001. By default the correction is off (factor 1.0). The app does not read the video's frame rate from the engine, so the decision does not depend on the stack. A subagent found that HTML video in Chromium has no frame rate property (it can only be estimated through `requestVideoFrameCallback`), and that Media3 (`Format.frameRate`), libVLC (`i_frame_rate_num`/`i_frame_rate_den`) and libmpv (`container-fps`, `estimated-vf-fps`) report container metadata that can be wrong or missing and is only an average for variable frame rate video.
- Subtitle offset: stored in milliseconds; buttons and keys change it in steps of 100 ms; shown in seconds with one decimal (`+1.3 s`); a positive offset shows Cues later; the range is not limited.
- Order: correction first, then offset: `t_video = t_srt × source / target + offset`. The offset is in video time and does not change when the frame rate pair changes.
- Scope: Track 1 and Track 2 each have their own pair and offset, since their files often come from different releases. Loading a new file into a track resets its pair and offset to the defaults. Whether they are remembered per video file belongs to the MVP persistence model on the map.
- Controls: the "Subtitles" menu gets, per track, two drop-down lists (source and target frame rate) and the offset with -/+ buttons (100 ms) and a reset button, on both Linux and Android. On Linux, fixed keys change the offset: Z/X -100/+100 ms for Track 1, Shift+Z/Shift+X for Track 2; the frame rate has no keys. Every change applies at once and shows an on-screen message for 2 s (`Track 1 offset +0.3 s`).
- Cue navigation works on the corrected times.
- Edges: a Cue whose corrected end is at or before 0 is not shown and Cue navigation skips it; a Cue that starts before 0 and ends after it is shown from 0; Cues past the end of the video never come up. Cues are not removed, so they return when the offset changes back. The SRT file is never rewritten.
