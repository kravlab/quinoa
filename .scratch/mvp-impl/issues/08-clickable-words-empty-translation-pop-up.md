# 08: Clickable Words and empty Translation pop-up

Source: the MVP specification (docs/specs/mvp.md); the rules cited below are normative, and the specification wins over this ticket.

**What to build:** In the desktop UI every Word of both Subtitle tracks is highlighted under the pointer and clickable. A click pauses the video and opens a Translation pop-up anchored to the Word; since no dictionary is connected yet, the pop-up shows a message and a "connect a dictionary" button that opens an empty dictionary settings panel over the video. Closing the pop-up resumes playback only if the video was playing, and the control panel stays visible while the pop-up is open.

**Blocked by:** 03: Full desktop player controls, 05: Subtitles menu, Track 2 and Subtitle encodings

**Status:** ready-for-agent

- [x] Word splitting runs in `core` over the run text of a Cue; a Word is a run of letters and digits, and an apostrophe or hyphen from the sets of DICT-10 between two such characters does not split it; punctuation and whitespace are not clickable; the em dash is not a hyphen (POP-1).
- [x] A line break inside a Cue separates Words and Words hyphenated across lines are not joined; a no-break space and the direction marks separate Words (POP-2).
- [x] Style runs do not split a Word, and the lookup gets the text without tags (POP-3).
- [x] A Word made only of digits is not clickable; a Word that mixes digits and letters is clickable (POP-4).
- [x] Text of languages written without spaces is not segmented (POP-5).
- [x] Letters are `\p{L}` and digits `\p{N}`; a combining mark follows a Word character as part of the Word; ZWNJ and ZWJ between two Word characters do not split the Word (POP-20).
- [ ] Both Subtitle tracks are clickable the same way, with the same Word rules and pop-up; clickability is not switchable per track; there is no sentence button and no sentence translation (POP-6).
- [ ] A click on a Word pauses the video and opens the Translation pop-up for it; the pop-up opens also when no dictionary has the Word (POP-7).
- [x] Closing the pop-up resumes playback only if the video was playing at the moment of the first click; a click on another Word while the pop-up is open replaces its content, cancels the running lookups and keeps the original "was playing" state; pressing play or seeking while the pop-up is open closes it and playback does not resume automatically (POP-8).
- [ ] The Word under the pointer is highlighted with no hover tooltip, and the clicked Word stays highlighted while the pop-up is open; the highlight is a translucent background behind the Word (POP-15; SUB-41, Word highlight part).
- [ ] The desktop pop-up is a panel anchored to the clicked Word inside the video area, with a bounded size, a scrolling article and Tabs on top: above its Cue for a Word of Track 1 and below its Cue (towards the centre) for a Word of Track 2; a Cue of several lines counts as a whole, so the panel never covers its text; a click on another Word, also of the other track, moves it to that Word (POP-16).
- [ ] The panel is as wide as the smaller of 400 px and 90% of the video area width; its height fits its content but is at most 50% of the video area height and at most the space between the Cue and the area's edge on the side where it opens; the article scrolls and the panel shifts horizontally to stay inside the area (POP-22).
- [x] When the clicked Word is no longer on the screen while the pop-up is open (its Subtitle track was hidden, unloaded, replaced or read in another encoding, or its Cue is no longer an Active Cue), the pop-up closes and playback resumes as POP-8 states, but not when the user's play or seek took the Word off the screen (POP-23).
- [ ] Opening the dictionary settings from the pop-up, with the "connect a dictionary" button here, closes the pop-up and leaves the video paused (POP-24).
- [ ] The desktop pop-up closes on Esc, a click outside it and its close button; the command is `pop.close` (POP-17).
- [x] `core` keeps a registry of Translation source types and the Translation pop-up builds its Tabs from the configured Translation sources; no source type is registered yet and the imported dictionary type comes with the dictionary tickets; each source declares what it translates and how its result is shown (ARCH-16, SEAM-4).
- [x] A translation request carries the text, its kind (Word or sentence) and its context (the text of the Cue the Word came from); a lookup is asynchronous and cancellable through an `AbortSignal`; a result is "not found", an error code, or a list of articles each with its Headword, content type and body; the MVP requests Words only (ARCH-17, SEAM-5).
- [ ] When no dictionary is imported, Words stay clickable and the pop-up shows a message and a "connect a dictionary" button that opens the dictionary settings with `dict.open-settings` (POP-12).
- [ ] The dictionary settings open as an empty panel over the video; opening them does not pause the video or close the Playback session; the dictionary list and import come in 09; the mobile full-screen view comes in 12 (UI-9, desktop dictionary settings panel part).
- [ ] The dictionary settings panel closes with its close button (`app.close-panel`) (UI-9, desktop dictionary settings panel part).
- [ ] The control panel does not hide while the Translation pop-up is open (PLAY-10, pop-up part).
- [ ] Esc closes the Translation pop-up when it is open, otherwise the open panel (the dictionary settings now; Settings and the app menu in 13), and otherwise leaves fullscreen; Esc does not close Notices (PLAY-16, pop-up and panel parts).
- [ ] Tests at the levels QA-1 requires cover this ticket's rules, every new `platform` implementation passes a contract suite that also checks its fake (QA-2), and test data follows QA-20 and QA-21 (QA-1, QA-2, QA-20, QA-21).
- [ ] The gate as it exists at this point passes (QA-8).
