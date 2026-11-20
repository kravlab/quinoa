# 06: Frame rate correction, Subtitle offset and Cue navigation

Source: the MVP specification (docs/specs/mvp.md); the rules cited below are normative, and the specification wins over this ticket.

**What to build:** In the desktop UI the user fixes out-of-sync subtitles per track: picking a source and a target frame rate for Frame rate correction, and shifting the Subtitle offset in 100 ms steps from the Subtitles menu or with Z and X (Shift+Z and Shift+X for Track 2). Every change applies at once and shows a short centred feedback message. The user also jumps between Cues, to the previous, the next or the start of the current Cue, by keys or control panel buttons, following Track 1, or Track 2 when Track 1 is absent or hidden.

**Blocked by:** 05: Subtitles menu, Track 2 and Subtitle encodings

**Status:** ready-for-agent

- [ ] The Frame rate correction and Subtitle offset values feed the per-track time mapping over the model, which never changes the model (ARCH-14, correction values part).
- [ ] The mapped time is the file time scaled by source over target frame rate plus the offset, computed in double precision without rounding, with the Frame rate correction pair now selectable (SUB-24, frame rate part).
- [ ] Each Subtitle track has its own Frame rate correction: a source and a target frame rate, each picked by hand from 23.976, 24, 25, 29.97, 30, 50, 59.94 and 60, where 23.976, 29.97 and 59.94 are exactly 24000/1001, 30000/1001 and 60000/1001; the app does not read the video's frame rate from the engine; the command is `sub.set-frame-rate` with a track, a side and a frame rate (SUB-28).
- [ ] Frame rate correction applies before Subtitle offset; the offset is in video time and does not change when the frame rate pair changes (SUB-29).
- [ ] By default Frame rate correction is off (factor 1.0) and the Subtitle offset is 0 (SUB-30).
- [ ] Each Subtitle track has its own Subtitle offset, kept in milliseconds, changed in steps of 100 ms, positive showing Cues later, with no range limit, and shown in seconds with one decimal and a sign (`+1.3 s`); the commands are `sub.offset-step` and `sub.offset-reset` (SUB-31).
- [ ] The SRT file is never rewritten; the corrections are only a time mapping over the kept bytes (SUB-32).
- [ ] The desktop UI changes the offset with Z and X (-100 and +100 ms) for Track 1 and Shift+Z and Shift+X for Track 2, and the frame rate has no keys (SUB-33).
- [ ] The Subtitles menu has, per track, the source and target frame rate lists and the Subtitle offset with -, + and reset buttons; each item works the same in both UIs, with the mobile UI in 12 (PLAY-13, frame rate and offset items).
- [ ] Loading a new file into a track resets its Frame rate correction and Subtitle offset to the defaults of SUB-30; the exception for a video with a Video state comes in 07 (SUB-13).
- [ ] Every change of Frame rate correction or Subtitle offset applies at once and shows an on-screen feedback message for 2 s (for example, Track 1 offset +0.3 s), which is not a Notice (SUB-37).
- [ ] The feedback message is shown in the centre of the video area, one at a time; a new message replaces the shown one and restarts its 2 s; the message takes no pointer or touch input (SUB-42; the mobile UI in 12).
- [ ] Cue navigation follows Track 1, or Track 2 when Track 1 is not loaded or hidden, and works on mapped times (PLAY-7).
- [ ] With the reference Cue defined as the Active Cue with the latest start (the last Active Cue in model order) or, when no Cue is active, the last Cue that ended (largest mapped end at or before the current time, ties to the later in model order), "start of the current Cue" (`cue.start-of-current`) seeks to the reference Cue and does nothing when there is none (PLAY-7).
- [ ] "Previous Cue" (`cue.previous`) seeks to the Cue before the reference Cue in model order, and "next Cue" (`cue.next`) seeks to the first Cue whose mapped start is after the current time (PLAY-7).
- [ ] Cues whose mapped end is at or before 0 are skipped by navigation, and every seek targets the target Cue's mapped start plus 1 ms (PLAY-7).
- [ ] The desktop keys are Left, Right and Backspace for the three Cue commands, bound as in Appendix B (PLAY-15, keys for this ticket's commands).
- [ ] The control panel has buttons for previous Cue, start of the current Cue, next Cue, seek -5 s and seek +5 s; the mobile UI gets the same buttons in 12 (PLAY-9, desktop UI).
- [ ] Tests at the levels QA-1 requires cover this ticket's rules, every new `platform` implementation passes a contract suite that also checks its fake (QA-2), and test data follows QA-20 and QA-21 (QA-1, QA-2, QA-20, QA-21).
- [ ] The gate as it exists at this point passes (QA-8).
