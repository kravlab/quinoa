# 02: Open and play a video, with Notices

Source: the MVP specification (docs/specs/mvp.md); the rules cited below are normative, and the specification wins over this ticket.

**What to build:** In the desktop UI the user presses Open, or "Open file" in the empty video area, picks one video in the system file dialog and watches it: it opens paused at 0 once the browser has loaded its metadata, plays and pauses, and the time slider follows playback and seeks. A bad pick, an unplayable video or an unexpected error shows a Notice in a stack in the top right corner, while the current Playback session stays untouched. Every button and key goes through commands from a catalog, and every message comes from a message catalog.

**Blocked by:** 01: Project skeleton, quality gate, CI and start checks

**Status:** resolved

- [x] The Open command shows one system file dialog that accepts several files at once; the command is `app.open-file` (OPEN-1).
- [x] `FileAccess` lets the user pick several files at once and returns each as a `PickedFile` with name, size and a `read` of an offset and a length; video bytes are read through it (ARCH-18).
- [x] The desktop implementation of `FileAccess` uses File System Access and stores no file handles; the Android `<input>` implementation comes in 12 and the Video state lookup by fingerprint in 07 (STORE-14, desktop File System Access part).
- [x] `FileAccess` stays extendable with reopening a remembered file, answering with the file, "permission needed" or "pick again", without changing how files are picked (SEAM-9).
- [x] A picked file is a video exactly when its name ends, in any case, with a dot and one of the fifteen listed extensions; the list is a `core` constant; a listed file the browser cannot play is handled as in the "video cannot be opened" criterion below (OPEN-14).
- [x] When the picked files contain no video or more than one, nothing opens, the current Playback session stays as it is, and an error Notice "no single video picked" (`open.no-single-video`) is shown (OPEN-2).
- [x] In this ticket every non-video picked file is ignored with one warning Notice "picked files ignored" (`open.files-ignored`) listing their names; the same-name SRT becoming Track 1 comes in 04 and Track 2 only through the Subtitles menu in 05 (OPEN-4, partial).
- [x] Opening succeeds only when the engine has reported the video's metadata; an answer of `canPlayType` alone does not count as success (OPEN-5).
- [x] The current Playback session closes only after the new video has loaded, and only one Playback session is open at a time (OPEN-6).
- [x] When the new video cannot be opened (format not supported, file not readable), the current Playback session stays open and an error Notice "video cannot be opened" (`open.video-cannot-open`) names the file and the reason, with an "Open file" action; with no Playback session open, the empty video area shows the same text inline with the same action. Dropping the SRT files picked with the video comes in 04 and not creating a Video state in 07 (OPEN-7).
- [x] A video opens paused at 0; restoring a remembered position for a video with a Video state comes in 07 (OPEN-16).
- [x] `PlayerEngine` lives in `core` and can open a source, play, pause, seek, set speed, volume and mute, report time, duration, paused, ended and errors, list embedded text tracks and say whether it can play a file; the `<video>` implementation always returns an empty list of embedded text tracks (ARCH-9).
- [x] The UI hands the engine a container element and the engine creates its own surface in it; the subtitle layer and the rule that Cue timing reads time only from the engine come in 04 (ARCH-10, engine surface part).
- [x] The composition root picks the engine per file, the `<video>` engine being the only one; `core` hands the engine only a `PickedFile`, and the `<video>` engine takes the underlying `File` from its own `PickedFile` wrapper (ARCH-11).
- [x] The Playback session, the engine and the video area use only `PlayerEngine` and do not assume the engine is `<video>` (SEAM-1).
- [x] The player has play/pause and a time slider showing the current time and the duration; the slider seeks through `play.seek-to` and play/pause is `play.toggle`; Stop, seek steps, volume, fullscreen and the Speed menu come in 03 (PLAY-1, play/pause and time slider part).
- [x] The `<video>` engine reports time on every animation frame during playback by reading the current time, and on seek, pause, play, rate change and end; the frame loop stops while paused (PLAY-18).
- [x] `core` exposes observable values through the Svelte store contract without importing Svelte; the UI reads them as stores and changes state only by calling `core` commands (ARCH-7).
- [x] `core` returns no human-readable text; errors, warnings and on-screen feedback are typed codes with parameters that the UI turns into text (ARCH-8, SEAM-12).
- [x] Every UI string comes from a message catalog in `ui/shared`, by key with parameters, never from markup; English only, no language switch (UI-7, SEAM-12).
- [x] `core` defines a catalog of commands with ids, and panel buttons, keys and the actions of codes invoke commands by id; this ticket introduces `play.toggle`, `play.seek-to`, `app.open-file` and `app.reload` (UI-8).
- [x] Panel buttons and keys are bound to commands by command id; a click on a Word is not a binding and is handled by the subtitle layer in 04 (UI-5, SEAM-11).
- [x] Bindings are data, one table from input event to command id for the desktop UI, resolved in `ui/desktop`, with fixed defaults that are neither editable nor persisted (UI-6, SEAM-11).
- [x] Command ids use the format area, dot, kebab-name; a command that acts on a track or takes a step gets its arguments from the binding table (UI-10).
- [x] The control panel has an Open button and the empty video area an "Open file" button, both running `app.open-file`; the app menu button comes in 13 (UI-9, Open button and empty-area "Open file" part, desktop).
- [x] Every error, warning and log-only event is a typed code in `core` with a level (error, warning, log-only); the on-screen feedback of SUB-37 is a separate channel and not a Notice (ERR-1).
- [x] `core` keeps a code catalog as data: for each code its level, whether it gives a Notice, its inline surface and its actions as command ids; this ticket registers `open.no-single-video`, `open.files-ignored`, `open.video-cannot-open` and `app.unexpected-error` as in Appendix A (ERR-2).
- [x] A code identifier is a string area, dot, kebab-name with the area one of `open`, `play`, `sub`, `dict`, `store`, `app` and `build`; identifiers are stable and never reused (ERR-18).
- [x] A code is shown inline, as a Notice or both, as Appendix A states; the app has no modal dialogs (ERR-3).
- [x] An inline code is part of the observable state of its object and is shown at that object while the object is in that state; in this ticket the object is the video area, and the track row, dictionary row and Tab come with their tickets (ERR-4, video area part).
- [x] Notices are an observable queue in `core`; a repeat of a shown code with the same parameters is not added again; at most 3 Notices are visible, the newest on top (ERR-5).
- [x] In the desktop UI a warning Notice hides itself after 6 s, except "close other windows" and "new version available" (14); the timer stops while the pointer is over the Notice; an error Notice stays until closed with its × button or one of its actions is used; a Notice whose cause is gone hides itself; the hide timer and the layout live in `ui/desktop` (ERR-6, desktop part).
- [x] The 6 s hide of a warning Notice is tested in the UI component tests of the desktop UI; the 5 s position write and the 3 s `blocked` wait are tested with a fake `Clock` in 07 and 14 (QA-3, 6 s Notice hide part).
- [x] Notices do not pause the video; only an engine error does (ERR-7).
- [x] In the desktop UI Notices are a stack in the top right corner of the video area; moving Track 2 below the stack comes in 05 and the mobile layout in 12 (ERR-8, desktop stack part).
- [x] Codes with the once-per-series rule show a Notice for the first failure, only log further failures until the operation succeeds again, and then show a Notice for the next failure; "unexpected error" (`app.unexpected-error`) uses it here and "state not saved" in 07 (ERR-9).
- [x] Global handlers turn an exception without a typed code, an unhandled rejection and an error in a Worker outside its handlers into "unexpected error" (`app.unexpected-error`) with the full stack in the log; one error Notice "Something went wrong" with a "Reload" action (`app.reload`) is shown per series, and the app keeps running. Saving the position before reload comes in 07; the full stack of an error in a Worker and the unhandled rejections in a Worker come in 09, until then the log has the text and the place of the error (ERR-14, without the stack and the rejections of a Worker).
- [x] The text of a code is one sentence about what happened, naming the object, and when useful a second sentence about what to do; actions are buttons; browser error codes, stacks and internal names go only to the log (ERR-16).
- [x] Every code, shown or not, is logged through `Logger` with its code, level, parameters and cause; the `Logger` seam takes those four and the console implementation writes to the console only and sends nothing anywhere; the app has no log view (ERR-17, ARCH-19 Logger part).
- [x] Video fixtures are tiny synthetic files generated with ffmpeg, with the script and its output committed: H.264/AAC mp4, VP9/Opus webm, HEVC, a truncated file, a non-video file named `.mp4`, and a clip of a few seconds with a visible timecode (QA-24).
- [x] A test pins the expected `canPlayType` answers and the playback of every video fixture (QA-5, `canPlayType` pins part).
- [x] The WebKit project runs the `canPlayType` and `<video>` error tests; the SRT decoding and encoding tests join it in 05 (QA-6, `canPlayType` and `<video>` error part).
- [x] A test confirms that the success of opening a video is detected by metadata; the subtitle timing test on the timecode clip comes in 04 (QA-28, OPEN-5 metadata test part).
- [x] Tests at the levels QA-1 requires cover this ticket's rules, every new `platform` implementation passes a contract suite that also checks its fake (QA-2), and test data follows QA-20 and QA-21 (QA-1, QA-2, QA-20, QA-21).
- [x] The gate as it exists at this point passes (QA-8).
