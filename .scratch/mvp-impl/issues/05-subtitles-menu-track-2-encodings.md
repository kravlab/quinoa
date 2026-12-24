# 05: Subtitles menu, Track 2 and Subtitle encodings

Source: the MVP specification (docs/specs/mvp.md); the rules cited below are normative, and the specification wins over this ticket.

**What to build:** In the desktop UI the user opens a Subtitles menu and, for each of Track 1 and Track 2, picks a file, unloads it, shows or hides it and sets its font size; Track 2 appears at the top and both tracks stack independently, with keys 1 and 2 toggling them. When the text looks wrongly decoded the user sees a warning on the track row and a Notice, opens the Encoding item through "Change encoding" and picks another encoding, and the kept bytes are decoded again without picking the file again. Notices never cover Track 2.

**Blocked by:** 04: Track 1 from a same-name SRT, shown in sync

**Status:** ready-for-agent

- [ ] The Subtitles menu has, for each of Track 1 and Track 2, pick a file (replaces the current one), unload, show/hide, font size and the Encoding item; the frame rate lists and the Subtitle offset items come in 06; each item works the same in both UIs, with the mobile UI in 12 (PLAY-13, all items except frame rate and offset).
- [ ] Loading a file into a track through the Subtitles menu follows the recognition, size, error and parsing behaviour of 04; the reset of Frame rate correction and Subtitle offset on loading comes in 06; the commands are `sub.pick-file` and `sub.unload` (PLAY-14).
- [ ] Track 2 is loadable only through the Subtitles menu; no file picked together with the video becomes Track 2 (OPEN-4, Track 2 only through the Subtitles menu part).
- [x] When a picked SRT file cannot be read, is not recognized or is too large, an error Notice is shown and the previous track in that place stays; the Notice codes are those of 04 (SUB-12, previous track stays).
- [x] Every encoding of the WHATWG Encoding Standard is accepted except `replacement` and `x-user-defined` (SUB-1).
- [x] The automatic Subtitle encoding choice now has its detector step: after the byte order mark and strict UTF-8 steps, the best-ranked candidate of `CharsetDetector` that `TextDecoding` supports is used before the `windows-1252` fallback (SUB-2, step 3).
- [x] `CharsetDetector` turns bytes into ranked encoding labels, implemented in `platform` on the `chardet` package (ARCH-15, `CharsetDetector` part).
- [ ] The Encoding item of each track lists "Auto" first, which runs the automatic choice again and clears a manual choice, then every accepted encoding grouped by script; the current encoding is marked and so is an automatic choice; the command is `sub.set-encoding` (SUB-5).
- [ ] After "Auto" the Encoding item lists the nineteen groups of the rule in its order, from Unicode to Vietnamese, each with its encodings in the rule's order; the group names are UI strings from the message catalog (SUB-39).
- [x] A loaded track keeps its original bytes; a new Encoding choice decodes and parses them again without picking the file again; a manual choice is part of the Subtitle track's state, and its storage comes in 07 (SUB-6).
- [x] When the decoded text contains U+FFFD the track is loaded and shown and the warning "wrong encoding suspected" (`sub.wrong-encoding`) is reported (SUB-7).
- [ ] "unparsable subtitles" (`sub.unparsable`) also shows an inline mark on the track's row in the Subtitles menu with "Change encoding" and "Unload" (SUB-14, inline part; ERR-10).
- [ ] "subtitles partly skipped" (`sub.partly-skipped`) also shows an inline mark on the track's row with "Change encoding" (SUB-18, inline part).
- [ ] "wrong encoding suspected" and "subtitles partly skipped" each give a warning Notice and an inline mark on the track's row with "Change encoding" (ERR-11).
- [ ] An inline code is part of the observable state of its Subtitle track and is shown at the track's row for as long as the track is in that state; the mark goes away when its cause is removed, for example after a new encoding choice fixes the text (ERR-4, track row).
- [ ] "Change encoding" (`sub.open-encoding`) opens that track's Encoding item (ERR-12).
- [x] A Notice whose track was unloaded hides itself (ERR-6, track unload case).
- [x] Track 1 is shown at the bottom and Track 2 at the top of the video, positions are not settable, each track is shown or hidden on its own and a hidden track stays loaded (SUB-34).
- [x] All Active Cues of a track are shown stacked in model order, the earliest at the track's edge (bottom for Track 1, top for Track 2) and later ones towards the centre with no limit; when an earlier Cue ends the remaining ones move towards the edge (SUB-35).
- [ ] The keys 1 and 2 show or hide Track 1 and Track 2 (`sub.toggle-visible`), as in Appendix B (PLAY-15, keys for this ticket's commands).
- [ ] The font size control of each track (`sub.set-font-size`) has the range 2% to 10%, the step 0.5% and shows the value as 5.0 %; the range and step are constants in `core` (SUB-40, control: range, step, display).
- [ ] While a Notice is shown, Track 2 moves below the Notice stack, so Notices never cover clickable Words (ERR-8, Track 2 below Notices).
- [x] The WebKit project also runs the SRT decoding and automatic encoding tests (QA-6, encoding part).
- [x] SRT fixtures are generated from UTF-8 texts written for the project (Czech and Polish, Russian, French and German, Japanese, Simplified and Traditional Chinese, Korean), each in a short and an ordinary length, encoded with `iconv-lite` into the encodings listed by the rule; the generator decodes each written file strictly and fails on any difference from the source; fixtures for broken files, tags, entities, Word rules and Frame rate correction and Subtitle offset edges are written by hand (QA-22).
- [ ] Decoding with an explicit encoding and the policy steps of SUB-2 and SUB-3 are strict tests in Chrome and WebKit; the automatic choice is strict on ordinary-length files and, on short files, checked against an expected-results table of known misdetections that fails on any difference including an improvement; a test checks that the Encoding item re-decodes a misdetected track into the right text (QA-23).
- [ ] Tests at the levels QA-1 requires cover this ticket's rules, every new `platform` implementation passes a contract suite that also checks its fake (QA-2), and test data follows QA-20 and QA-21 (QA-1, QA-2, QA-20, QA-21).
- [ ] The gate as it exists at this point passes (QA-8).
