# Open questions of the MVP specification

Type: grilling
Status: open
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
