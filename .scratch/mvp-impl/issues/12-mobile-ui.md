# 12: Mobile UI

Source: the MVP specification (docs/specs/mvp.md); the rules cited below are normative, and the specification wins over this ticket.

**What to build:** On a touch device the user gets a mobile UI over the same logic with every player, Subtitle track, Cue navigation and Notice feature of the desktop UI: files are picked through the system file input, the volume is left to the hardware keys with a mute button only, a tap on the video shows the control panel, Notices are full-width and close with a sideways swipe, the Translation pop-up is a bottom sheet with Track 1 moved above it, and the dictionary settings are a full-screen view with Back. Touch targets are at least 48 px, and the orientation follows the device.

**Blocked by:** 06: Frame rate correction, Subtitle offset and Cue navigation, 10: Word lookup and dictionary management

**Status:** ready-for-agent

- [ ] The mobile UI has its own screens and input over the same `core` and `ui/shared`, loaded by its own dynamic import in the same build and origin; the minimal shell of 01 becomes the full UI (UI-1, mobile UI).
- [ ] The mobile UI works with every player, Subtitle track, Cue navigation, feedback message, fullscreen and Notice feature of the desktop UI, with the differences only where this ticket and the specification state them; this includes the control panel buttons for Cue navigation and seeking, fullscreen through the Fullscreen API when available, and the centred feedback message (PLAY-9, PLAY-5, SUB-42, UI-1).
- [ ] On Android, files are picked through `<input type=file multiple>` with the always-re-pick implementation of `FileAccess` and no stored file handles, and a Video state is found only by the Video fingerprint of the picked file (STORE-14, Android `<input>` part).
- [ ] On Android the orientation follows the device and the system rotation lock; entering or leaving fullscreen does not change it (PLAY-6).
- [ ] The mobile UI has only a mute button and no volume control; volume is left to the device's hardware keys (PLAY-8, mobile part).
- [ ] During playback the control panel hides after 3 s without input and is shown again by a tap on the video outside Words; it does not hide while paused or while the Translation pop-up is open (PLAY-10, mobile part).
- [ ] The mobile UI has no gestures on the video; a tap on a Word is a click (PLAY-17).
- [ ] A tap on a Word is the click that opens the Translation pop-up; there is no long press (POP-9).
- [ ] In the mobile UI the pop-up is a bottom sheet no taller than half the screen with Tabs on top; while it is open Track 1 moves above the sheet and stays clickable with the clicked Word highlighted, and Track 2 stays at the top (POP-18).
- [ ] The bottom sheet closes on a tap outside it, a swipe down and the system Back action (`pop.close`) (POP-19).
- [ ] In the mobile UI the control panel has an Open button and the empty video area an "Open file" button, and the dictionary settings are a full-screen view with Back (`app.close-panel`); opening them does not pause the video or close the Playback session; the app menu button and its items come in 13 (UI-9, mobile parts).
- [ ] Every item of the Subtitles menu (pick a file, unload, show/hide, font size, frame rate lists, Subtitle offset, Encoding) works the same in the mobile UI as in the desktop UI (PLAY-13, each item works the same in both UIs).
- [ ] Touch targets in the mobile UI are at least 48 by 48 CSS px; the other visual design rules come in 13 (UI-11, touch target part).
- [ ] In the mobile UI a warning Notice hides after 6 s with the exceptions of the specification, an error Notice stays until closed or an action is used, and the hide timer and layout live in `ui/mobile` (ERR-6, mobile part).
- [ ] In the mobile UI Notices are a full-width stack at the top and a sideways swipe closes a Notice; while a Notice is shown Track 2 moves below the stack (ERR-8, mobile part).
- [ ] End-to-end tests in Chrome on Linux run in a desktop project (mouse, keyboard, fullscreen, Cue and Z/X keys) and a mobile project (touch and a mobile viewport: bottom sheet, Cue panel buttons, `<input>` for files), sharing scenarios where behaviour is shared; the mobile project picks the UI through emulated `pointer: coarse`, and the setting-based fallback of the rule is possible only after 13 (QA-14, desktop and mobile projects).
- [ ] Tests at the levels QA-1 requires cover this ticket's rules, every new `platform` implementation passes a contract suite that also checks its fake (QA-2), and test data follows QA-20 and QA-21 (QA-1, QA-2, QA-20, QA-21).
- [ ] The gate as it exists at this point passes (QA-8).
