# Open questions of the MVP specification

Type: grilling
Status: resolved
Blocked by: 26

## Question

How is each `OPEN QUESTION:` of [docs/specs/mvp.md](../../../docs/specs/mvp.md) answered? They are details no ticket of [Map: Quinoa MVP specification](../map.md) decides, found while [Write the MVP specification](26-write-mvp-spec.md). Each answer becomes a rule with a new ID in the specification (section 2 of it), and its `OPEN QUESTION:` line is removed. By section:

- 4 Opening a video: how a picked file is classified as a video (extension, MIME type, `canPlayType` or content) and whether the base-name match of OPEN-3 ignores case; whether a video without a Video state starts playing or opens paused at 0.
- 5 Player: initial speed and volume without a Video state; what speed down and up do at 0.5 and 2.0; the step of the volume keys.
- 6 Subtitle tracks: the full list and order of the script groups in the Encoding item; the initial default font size per track and the range and step of the font size control; where the feedback message of SUB-37 is placed.
- 7 Clickable Words and Translation pop-up: which Unicode categories count as letters and digits for POP-1 (combining marks inside a Word); in which order the Tab shows the parts found by the hyphen split (DICT-18); what the pop-up shows when dictionaries are imported but none is enabled; the size bounds of the desktop panel.
- 8 Dictionaries: how picked files are grouped into dictionaries when one pick holds several, and whether a folder can be picked; which `.ifo` `version` values are supported; how much free space counts as enough for DICT-9 and how the refusal is shown; how a dictionary that needs importing again under DICT-13 is shown (cannot arise in the MVP); the cap of forms per entry and how a dictionary "where expansion explodes" is detected; how the user supplies a Hunspell pair and associates it with a dictionary.
- 10 Errors and Notices: the identifiers of the error codes; the list of APIs ERR-13 detects at start; the level and surface of "video state unavailable" (OPEN-12), "not enough space" (DICT-9), "hunspell data unusable" (DICT-24), "close other windows" (BUILD-16) and "new version available" (BUILD-12) beyond what the rules state.
- 11 UI: where the Open command and the dictionary settings are reached in each UI; the command ids; `theme_color`, `background_color` and the visual design of both UIs.
- 13 Quality: which TypeScript project type-checks the Worker files (they need the WebWorker lib).

## Answer

Every `OPEN QUESTION:` of [docs/specs/mvp.md](../../../docs/specs/mvp.md) is answered by a new rule or a change of an existing one; the marker remains only in its definition in section 2. The rules hold the detail; this is the index.

- 4 Opening a video: a video is recognized by a fixed list of extensions in any case (OPEN-14); the SRT base name is compared ignoring case, the case-equal match winning (OPEN-15); a video without a Video state opens paused at 0 (OPEN-16).
- 5 Player: speed 1.0 without a Video state (PLAY-20); volume 1.0 and unmuted until App settings hold one (PLAY-21); no speed wrap at 0.5 and 2.0 (PLAY-22); volume keys step 0.05 and unmute (PLAY-23); fullscreen only where the browser provides it (PLAY-5 amended); Esc closes the pop-up, then an open panel, then fullscreen (PLAY-16 amended).
- 6 Subtitle tracks: Encoding groups and order (SUB-39); font size 5% of the video height for both tracks, 2% to 10%, step 0.5% (SUB-40); white text with a black outline, `system-ui`, centred (SUB-41, SUB-36 amended); the offset message in the centre of the video area (SUB-42).
- 7 Clickable Words: `\p{L}`, `\p{N}`, following `\p{M}`, inner ZWNJ/ZWJ (POP-20); hyphen split: the joined key stops the step, otherwise parts in text order (DICT-18, POP-11 amended); "No dictionary is enabled" with a "Dictionary settings" button (POP-21); desktop panel at most min(400 px, 90%) wide and 50% high (POP-22).
- 8 Dictionaries: files only, grouped by the `.ifo` base name (DICT-26); `.ifo` versions `2.4.2` and `3.0.0` only (DICT-27); free space at least 4 times the picked size, else the whole pick is refused (DICT-28); at most 500 forms per entry, expansion stopped above 100 pairs per entry on average (DICT-29); one Hunspell pair in the same pick applies to all its dictionaries (DICT-30); a repeated import replaces the dictionary after success (DICT-31, new gap); "Remove" with confirmation in the row (DICT-32, DICT-25 amended, new gap); the re-import display of DICT-13 moves to section 14 with `KeyNormalizer` version 2.
- 10 Errors and Notices: code ids `<area>.<kebab-name>` in Appendix A (ERR-18); blocking and non-blocking start checks (ERR-19); levels and surfaces of the five open codes, the two update warnings without auto-hide (ERR-20, ERR-6 amended).
- 11 UI: an Open button and an app menu in both UIs, dictionary settings as a panel or a full-screen view (UI-9, UI-4 amended); command ids with binding arguments in Appendix B, with rows for the volume slider, dictionary enablement and order, the UI choice and closing a panel (UI-10); a dark theme, `#000000` manifest colours, `system-ui`, WCAG 2.2 AA, 48 px touch targets, the rest left to the implementer (UI-11).
- 13 Quality: a separate `worker` TypeScript project with `lib: ["es2023", "webworker"]` (QA-29, QA-7 and QA-8 amended).

Facts behind the answers came from the research of [StarDict format, parsers, and a fast lookup representation](04-stardict-format.md) (`.ifo` versions), [Inflected forms and Hunspell data in the browser](13-inflected-forms-hunspell.md) (forms per entry by language), the former Chromium encoding menu categories, and the TypeScript team's guidance on DOM and WebWorker libs. The numbers of SUB-40, SUB-41, POP-22, DICT-28 and DICT-29 are starting values held as `core` constants or style defaults, not measurements.
