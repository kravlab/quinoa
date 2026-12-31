# Switching between the Audio tracks of a video

**Status:** resolved

Terms follow the glossary (Audio track, Audio preference, Video state, App settings, Playback session, Notice). Rule ids such as PLAY-1 are those of the MVP specification. Why the header of the video is changed in memory is in ADR 0004.

## Problem Statement

A video file often holds several Audio tracks: the original speech, a dub, a commentary. Quinoa plays the one that the browser picks and has no way to hear another. A person who learns a language cannot switch from the dub to the original speech, and does not even see that the file has it.

## Solution

When a video has two or more Audio tracks, the control panel of both UIs has an "Audio" button. It opens a list of the tracks with their language, name, codec and channels, and a chosen track is heard from the same moment of the video. In the desktop UI the key A goes through the tracks in turn. After every switch the new track is named in the centre of the video for 2 s.

Quinoa remembers the chosen Audio track of each video. A new video opens with the track that has the language and name of the one chosen last. A track that the browser cannot decode (AC-3, E-AC-3, DTS) is in the list but cannot be chosen.

## User Stories

1. As a language learner, I want to choose an Audio track of the open video, so that I hear the speech in the language I learn.
2. As a language learner, I want to see all Audio tracks of the video in one list, so that I know what the file has.
3. As a language learner, I want to see the language and the name of each track, so that I can tell the original from a dub or a commentary.
4. As a language learner, I want to see the codec and channels of each track in small text, so that I can tell apart tracks of the same language.
5. As a language learner, I want a track without a language and a name to be called by its number ("Audio 3"), so that I can still choose it.
6. As a language learner, I want the current track to be marked in the list, so that I know what I hear.
7. As a language learner, I want the video to go on from the same moment after a switch, so that I can compare two languages of one sentence.
8. As a language learner, I want a paused video to stay paused and a playing one to play on after a switch, so that a switch changes nothing but the sound.
9. As a language learner, I want the speed, the volume and mute to stay as they are after a switch, so that I do not set them again.
10. As a desktop user, I want to press A to go to the next track, and after the last one to the first, so that I can switch without the mouse.
11. As a desktop user, I want A to skip tracks that the browser cannot play, so that every press gives me a track I can hear.
12. As a user, I want to read the name of the new track over the video for 2 s after a switch from the list or by the key, so that I know which one is on.
13. As a mobile user, I want the same "Audio" button and list as on the desktop, so that I can switch by touch.
14. As a user, I want no "Audio" button for a video with one Audio track or none, so that the control panel has no useless control.
15. As a user, I want Quinoa to remember the Audio track of each video, so that I find it as I left it.
16. As a viewer of a series, I want a new episode to open in the language I chose last, so that I choose once and not in every episode.
17. As a viewer of a series, I want the track with the same name to be preferred among those of that language, so that I get the same dub and not the commentary.
18. As a user, I want a video whose track I chose myself to keep it, whatever I choose later in other videos, so that my choice for one video is not lost.
19. As a user, I want a new video without a track in my language to open with the default track of the file, so that it always has sound when it can.
20. As a user, I want only my own choice to change the remembered language, so that a video that opens with another track does not change it.
21. As a user, I want a track in AC-3, E-AC-3 or DTS to be shown but disabled with the reason, so that I know why I cannot hear it.
22. As a user, I want the track I had to come back with a message when a switch fails, so that I can go on watching.
23. As a user, I want a video whose tracks Quinoa cannot read to play as it does today, so that the new feature breaks no video.
24. As a user, I want my video file never to be changed on the disk, so that I can trust Quinoa with it.
25. As a returning user, I want my remembered videos and settings to stay after the update, so that I lose nothing.

## Implementation Decisions

### Which videos have the list

- The list works for MKV, WebM, MP4, M4V and MOV. For any other format, and when the header cannot be understood, the video plays as it does today, without the button.
- The "Audio" button is shown only when the video has two or more Audio tracks. Tracks that the browser cannot decode count.

### Reading and changing the header

- Quinoa reads the header with its own code, without a new dependency. The same reading gives the list of tracks (language, name, codec, channels, default mark) and the places to change.
- It reads only the header, never the whole video, which can be many GB.
- `<video>` stays the only engine. It gets a `Blob` made of slices of the picked file and a changed copy of the header (ADR 0004):
  - MKV and WebM: the entry of the chosen track is moved in front of the other audio entries. Nothing is removed, and the size of the header stays the same.
  - MP4, M4V and MOV: the chosen track gets the "enabled" flag, and the other audio tracks lose it.
- A track must not be hidden by blanking its entry: in the experiment that broke seeking or lost the sound in MKV and WebM.
- The file on the disk is never changed, and the Video fingerprint is still computed from the picked file.
- Whether a track can be decoded is asked of the browser, not looked up in a fixed list of codecs.

### Engine

- The existing `PlayerEngine` interface gets the list of the Audio tracks of the open video, each with whether it can be played, the current track, and an operation that switches to another one. No new interface is added.
- A switch keeps the position, the speed, the volume, mute and whether the video plays. While it runs, no other position is reported, so that Subtitle tracks and the time slider do not jump.
- When a switch fails, the track heard before comes back in the same state.
- A position at the duration always counts as the end of the video, also after a plain move there: Chrome can say so late and without an event.

### Which track a video opens with

The first of these that exists and that the browser can play:

1. the track in the Video state of this video;
2. the track with both the language and the name of the Audio preference;
3. the track of that language that the file marks as default;
4. the first track of that language;
5. the track that the file marks as default;
6. the first track in the file.

Rules 5 and 6 also apply to MKV, where Chrome itself does not follow the default mark. The track is in place before the Playback session accepts commands (OPEN-10), so no other track is heard first.

### What is remembered

- The Video state holds the chosen Audio track of the video. The App settings hold the Audio preference, the language and name of the track chosen last.
- Both are changed only by a choice of the user, from the list or by the key, and are written at once when the switch has succeeded. A track that a video opens with by rules 2 to 6 is not a choice.
- Both are optional fields. A record without them means that no track has been chosen yet. The schema version stays 1 and there is no migration.
- Accepted: a tab that still runs an old build can drop the field, because it writes the whole record.

### Commands, key and feedback

- The command catalog gets two commands: choose a given Audio track (the list) and go to the next one (the key).
- The desktop UI binds A to the next track. It goes through the tracks that can be played, in the order of the list, and starts again after the last one.
- Every switch, from the list or by the key, shows the name of the new track through the on-screen feedback of SUB-37 and SUB-42: in the centre, for 2 s.
- A failed switch gives an error Notice with a new typed code.

### User interface

- The "Audio" button stands next to the Speed and Subtitles menus in both UIs. It opens a list where one track is marked as current, as in the Speed menu.
- A row has the language and the name in its first line, and the codec and channels in small text below. The strings are in English, from the message catalog:

  ```
  ● English
    AAC, stereo
  ○ English · Commentary
    AAC, stereo
  ○ Russian · Dub
    AC-3, 5.1 — not supported by the browser
  ○ Audio 4
    Opus, stereo
  ```

- A track without a language and a name is called "Audio" with its place among the Audio tracks of the file, counted from 1.
- A track that the browser cannot play is disabled and says "not supported by the browser".

### Specification

- The implementation also brings the MVP specification up to date where this feature changes it: ARCH-9, PLAY-1, SUB-37, STORE-2, STORE-3, QA-15, QA-24, PLAY-25, PLAY-28, ERR-8, Appendix A, Appendix B, and the constraint of section 14 that only a WASM or JS pipeline can switch Audio tracks.

## Testing Decisions

A good test checks what a user or a caller can observe: which tone is heard, at which position, what the list shows, what is stored. It does not check how the header is held or how often the file is loaded.

- **App logic**, through the existing app harness with the fake engine: which track a video opens with (each of the six rules), what is remembered and when, the commands, the feedback, a failed switch, records without the new fields. Prior art: the tests of Video states, speed and sound in `core`.
- **Engine contract**, the one suite for the fake and the real `<video>` engine in Chrome: the list, a switch while paused and while playing, the state that is kept, a failed switch. For the real engine the heard track is told by its tone. Prior art: the `PlayerEngine` contract.
- **Header reading**, directly on bytes: each container, tracks without a language or name, default marks, damaged and cut headers. Prior art: the tests of the SRT parser.
- **Components** of both UIs: when the button is shown, the texts of the rows, the current and the disabled rows, the key A. Prior art: the tests of the Speed menu.
- **End to end** on the production build: a switch in the desktop and mobile projects, and a remembered track after opening the video again. The Android emulator smoke suite gets one switch, because the way was never tried on Android.
- **Fixtures**: tiny generated clips whose Audio tracks are different tones, with the script and its output committed (QA-24): MP4, MKV and WebM with two playable tracks, and MKV with an AC-3 track. In the clips with two playable tracks the default is not the first one; in the AC-3 clip it is the first one, AC-3 itself, so that a default that cannot be played is covered.
- A browser test holds the way Chromium picks a track, because no standard promises it.

## Out of Scope

- Playing AC-3, E-AC-3 and DTS: `.scratch/unsupported-audio-codecs/issues/01-decode-ac3-eac3-dts.md`.
- Containers other than MKV, WebM, MP4, M4V and MOV.
- Audio tracks in separate files, and two Audio tracks heard at once.
- A key for the previous track, and keys that the user can change.

## Further Notes

### What the experiment showed

Chromium 159, generated clips of 10 to 100 MB and 2 minutes, a switch in the middle: the right track was heard at the same position in MP4, MKV and WebM, about 40 to 70 ms after the switch began. In a file with an AC-3 track Chromium played the other track, without an error. Android, branded Chrome and real films were not tried.

### Decisions derived by the agent

These follow from existing rules or are needed to build the feature, but no question of the interview named them. They are approved together with this specification:

- D1. After a choice of a track that has a name but no language, the Audio preference is matched by the name alone. A choice of a track with neither does not change the Audio preference.
- D2. When the user switches again before a switch has ended, the last choice wins.
- D3. A switch is not a seek: an open Translation pop-up stays open (POP-8).
- D4. A held A does not repeat, and A does nothing when fewer than two tracks can be played.
- D5. The list behaves like the Speed menu in all other respects (PLAY-25, PLAY-28, UI-12, ERR-8).
- D6. A failed switch changes neither the Video state nor the Audio preference.
- D7. When a video cannot be opened with a changed header, it opens as it does today.
- D8. While "playback failed" is shown, a choice is remembered, and Retry reopens the video with that track.
- D9. A language whose code has no known name is shown by its code.
- D10. The ids are `play.set-audio-track` and `play.next-audio-track` for the commands and `play.audio-track-failed` for the code.
- D11. Whether a track can be decoded is asked of the browser. So a browser that does decode AC-3, E-AC-3 or DTS lets the user choose such a track.
- D12. A switch also keeps mute, and no other position is reported while it runs, so that Subtitle tracks and the time slider do not jump.
- D13. The track a video opens with is in place before the Playback session accepts commands.
- D14. A choice is written at once when its switch has succeeded (D6), so one whose switch is still under way when the video closes is not remembered. The Audio preference is kept in the App settings.
- D15. Out of scope are Audio tracks in separate files, two Audio tracks at once, a key for the previous track, and keys that the user can change.
- D16. The fixtures are MP4, MKV and WebM clips with two playable tracks where the default track is not the first one, and an MKV clip with an AC-3 track, which is its first and default one. A browser test holds the way Chromium picks a track.
- D17. Only the header is read, its size stays the same in MKV and WebM, no entry is blanked, and the Video fingerprint is computed from the picked file.
- D18. The implementation brings the MVP specification up to date in the places named under "Specification".
