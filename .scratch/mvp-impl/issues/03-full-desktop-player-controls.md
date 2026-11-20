# 03: Full desktop player controls

Source: the MVP specification (docs/specs/mvp.md); the rules cited below are normative, and the specification wins over this ticket.

**What to build:** In the desktop UI the user controls playback fully: Stop, seeking by 5 s, volume and mute, the Speed menu with its keys, fullscreen, and a control panel that hides while the video plays and returns when the mouse moves. Esc leaves fullscreen. When the video fails during playback, the video area shows an inline error with Retry, which reopens the same file at the current position, and Open file, while the Playback session stays open.

**Blocked by:** 02: Open and play a video, with Notices

**Status:** ready-for-agent

- [ ] The player has Stop, seek 5 s back and forward, volume with mute, fullscreen and a Speed menu in addition to the controls of 02; show/hide per Subtitle track and the Subtitles menu of PLAY-1 come in 05 (PLAY-1, rest).
- [ ] Stop pauses and returns to the start; the video stays open (the Subtitle tracks stay open once they exist); the command is `play.stop` with the key S (PLAY-2).
- [ ] Seek back and forward moves the position by 5 s; the commands are `play.seek-step` with the keys Ctrl+Left and Ctrl+Right (PLAY-3).
- [ ] Playback speed is one of the seven values 0.5, 0.75, 1.0, 1.25, 1.5, 1.75 and 2.0, chosen in the Speed menu (`play.set-speed`) or stepped with the keys `[` and `]` (`play.speed-step`), with pitch preserved (PLAY-4).
- [ ] The Speed menu lists exactly those seven values (PLAY-12).
- [ ] Speed down at 0.5 and speed up at 2.0 do nothing; the speed does not wrap around (PLAY-22).
- [ ] A video without a Video state opens at speed 1.0 and the speed is not carried over from other videos; restoring a remembered speed comes in 07 (PLAY-20, without the Video state part).
- [ ] The desktop UI has a volume control (`play.set-volume`) and a mute control (`play.toggle-mute`); the mobile mute-only rule comes in 12 (PLAY-8, desktop part).
- [ ] The volume keys Up and Down step the volume by 0.05 (`play.volume-step`), clamped to 0 to 1 with the result rounded to the step; volume up while muted unmutes (PLAY-23).
- [ ] Until App settings hold a volume the volume is 1.0 and mute is off; storing and restoring them comes in 07 (PLAY-21, defaults part).
- [ ] Fullscreen (`play.toggle-fullscreen`, key F) works through the Fullscreen API when the browser provides it; otherwise the fullscreen control and the F key do nothing visible and start is not blocked. Notices, and the overlays that come with later tickets (Subtitle tracks in 04, the Translation pop-up in 08), stay usable in fullscreen (PLAY-5, desktop UI; mobile in 12).
- [ ] During playback the control panel hides after 3 s without input, is shown again by moving the mouse, and does not hide while paused; the Translation pop-up condition comes in 08 and the tap in the mobile UI in 12 (PLAY-10, desktop part).
- [ ] Esc leaves fullscreen when no pop-up or panel is open, through `app.escape`; the pop-up and panel parts of the rule come in 08 (PLAY-16, fullscreen part).
- [ ] The desktop UI binds the fixed keys of Appendix B for the commands that exist by this ticket (Space, S, Ctrl+Left, Ctrl+Right, Up, Down, M, F, `[`, `]`, Esc); the keys of the Cue, Subtitle track and pop-up commands are bound in the tickets that introduce those commands; the key table is not editable (PLAY-15).
- [ ] When the engine reports an error during playback (decode error, file no longer readable), the video pauses, the Playback session stays open with its position kept, and the video area shows an inline error "playback failed" (`play.failed`, no Notice) with "Retry" (`play.retry`, reopens the same file at the current position) and "Open file" (`app.open-file`); menus keep working, and Subtitle tracks keep working once they exist; the error goes away after a successful Retry or when another video is opened (PLAY-19).
- [ ] Tests at the levels QA-1 requires cover this ticket's rules, every new `platform` implementation passes a contract suite that also checks its fake (QA-2), and test data follows QA-20 and QA-21 (QA-1, QA-2, QA-20, QA-21).
- [ ] The gate as it exists at this point passes (QA-8).
