# Player feature scope of the MVP

Type: grilling
Status: resolved

## Question

Which player features are part of the MVP? Decide: one or two subtitle tracks at once; which standard playback controls (time slider, volume, play/pause, stop, seek, subtitles on/off); fullscreen; playback speed; jumping to the previous/next Cue and to the start of the current Cue with keys; subtitle appearance settings; whether desktop and mobile already get separate UIs in the MVP.

## Answer

The MVP plays up to two subtitle tracks with the standard controls, fullscreen, playback speed and Cue navigation; the only appearance setting is font size; desktop and Android get separate UIs over shared player logic. Decided in a grilling session:

- Tracks: up to two at once. Track 1 is at the bottom of the video, track 2 at the top of the screen; positions are fixed. Each track is shown or hidden on its own; a hidden track stays loaded.
- Pop-up placement for track 2 (refines [Clickable subtitle behavior in the MVP](05-clickable-subtitles-behavior.md)): on desktop the panel for a word of track 2 opens below its line, towards the centre of the video. On Android track 2 stays at the top while the bottom sheet is open; track 1 moves above the sheet as already decided.
- Opening files: the video and each track are picked in the system file dialog. On Linux an SRT with the video's base name in the same folder (`movie.mkv` -> `movie.srt`) is loaded as track 1 automatically, where the sibling file is readable; whether a sandboxed (Flatpak) build can read it is decided with build and distribution. On Android there is no automatic loading: a picked file grants access to that file only, and a folder grant cannot cover the `Download` root on Android 11+ (research by a subagent, primary sources on developer.android.com).
  - Superseded by [Stack choice: PWA or Kotlin Multiplatform](08-stack-choice.md): Quinoa is a PWA, which cannot read a file next to a picked one, so there is no automatic loading on any platform; the open dialog accepts several files at once and an SRT with the video's base name becomes track 1.
- Standard controls: time slider with current time and duration, play/pause, stop, seek, volume with mute, subtitles on/off per track. Stop pauses and returns to the start; the file and tracks stay open. Seek moves 5 s back or forward.
- Fullscreen on both platforms; subtitles and the pop-up stay clickable in it.
- Playback speed: 0.5 to 2.0 in steps of 0.25 (seven values), pitch preserved. A subagent found runtime speed change with pitch preservation in all four candidate engines (HTML video in Chromium, Media3, libVLC, libmpv); their common range without muting is 0.25 to 8.
- Cue navigation: previous Cue, next Cue, start of the current Cue. It follows track 1, or track 2 when track 1 is not loaded or hidden. Between Cues, "start of the current Cue" goes to the start of the last Cue that ended; "previous" goes to the Cue before that one, "next" to the next Cue to start; before the first Cue "start of the current Cue" does nothing.
- Linux keys, fixed in the MVP (configurable hotkeys are out of scope): Space play/pause; Left/Right previous/next Cue; Backspace start of the current Cue; Ctrl+Left/Ctrl+Right seek -5 s/+5 s; Up/Down volume; M mute; F fullscreen; Esc closes the pop-up, otherwise leaves fullscreen; 1/2 show/hide track 1/track 2; `[`/`]` speed down/up; S stop.
- Android: the control panel has buttons for previous Cue, start of the current Cue, next Cue and seek -5 s/+5 s (Linux has the same buttons besides the keys). No gestures in the MVP, since a tap already clicks a word. Volume uses the device's hardware keys; the panel has only a mute button. Orientation follows the device and the system rotation lock; fullscreen does not change it.
- Subtitle appearance: only font size, set per track, as a scale relative to the video height so it looks the same in a window and in fullscreen. Colour, font and position use fixed defaults; the architecture keeps a track's style as data so they can be added later.
- Separate UIs: desktop (mouse and keyboard) and Android (touch) have their own screens and input over shared player and subtitle logic.
- Control panel: a "Subtitles" menu with, per track, pick a file (replaces the current one), unload, show/hide and font size; a "Speed" menu with the seven values. During playback the panel hides after 3 s without input (shown again by moving the mouse on Linux, by tapping the video outside words on Android); it does not hide on pause or while the pop-up is open. While the panel is visible, track 1 moves above it so the panel never covers clickable words. Subtitle fps and offset controls are decided in [Semantics of subtitle fps and offset for SRT](07-subtitle-fps-offset.md).
- Not decided here: whether loaded tracks, per-track font size and speed are remembered per file belongs to the MVP persistence model on the map.
