# Write the MVP specification

Type: task
Status: resolved
Blocked by: 19, 25

## Question

Write `docs/specs/mvp.md`, the destination of [Map: Quinoa MVP specification](../map.md), in the shape decided by [Shape and contents of the MVP specification](19-mvp-spec-shape.md), from every closed ticket of the map. Driven by the agent alone (AFK). Resolved when the specification exists and the answer records the traceability table, the list of replaced decisions, and the result of the fresh-agent review, with every mismatch decided by the human.

## Answer

The specification is written: [docs/specs/mvp.md](../../../docs/specs/mvp.md), about 13,500 words (above the 8,000-12,000 estimate of [Shape and contents of the MVP specification](19-mvp-spec-shape.md), because of the SRT parsing, testing and catalog detail), 15 sections plus Appendix A (error codes) and Appendix B (commands and key bindings), rules `ARCH-` to `SEAM-`. `GLOSSARY.md` gained one term, **Active Cue**. The specification still holds 23 `OPEN QUESTION:` lines: details no ticket decides; they graduate into [Open questions of the MVP specification](27-mvp-spec-open-questions.md).

### Traceability

Every Decisions-so-far entry of the map, its primary section and the rules that state it.

| Ticket | Primary section | Rule IDs |
|---|---|---|
| 01 Can a PWA meet Quinoa's requirements on Linux and Android? | 14 | SEAM-1, SEAM-2 (pipeline for AC-3/DTS/embedded tracks), section 14 "Known constraints" (translator framing, Apple Dictionary, WASM pipeline); ARCH-2 (Chromium target, revised by 08) |
| 02 Video playback options for KMP | 3 | Purely rationale for the stack choice (KMP not chosen); linked in section 3 Rationale. No rule. |
| 03 Webview options for KMP | 3 | Purely rationale for the stack choice (KMP not chosen); linked in section 3 Rationale. No rule. |
| 04 StarDict format, parsers, lookup representation | 8 | DICT-4, DICT-5, DICT-6, POP-14 (article types); key and lookup order replaced by 14 (DICT-10..DICT-19) |
| 05 Clickable subtitle behavior | 7 | POP-1..POP-19, DICT-25 (enablement, no language matching), PLAY-16 (Esc) |
| 06 Player feature scope | 5 | PLAY-1..PLAY-17, SUB-34, SUB-36 (positions, font size), UI-1 (separate UIs), Appendix B; auto-load replaced by OPEN-1..OPEN-4; navigation refined by PLAY-7 |
| 07 Subtitle fps and offset | 6 | SUB-24, SUB-25, SUB-38, SUB-28..SUB-33, SUB-37, SUB-13, PLAY-13, Appendix B (Z/X) |
| 08 Stack choice | 3 | ARCH-1, ARCH-2, OPEN-1, OPEN-3, DICT-4 (import once), PLAY-8 (mute only on mobile), section 14 table and Known constraints, section 15 |
| 09 Architecture seams | 3 | ARCH-3..ARCH-18, ARCH-24, STORE-1, STORE-5, UI-1, UI-2, UI-5..UI-8, SEAM-1..SEAM-14 |
| 12 SQLite engine | 8 | DICT-1, DICT-2, DICT-3, DICT-7, BUILD-5 (no COOP/COEP) |
| 13 Inflected forms and Hunspell | 8 | DICT-21, DICT-22, DICT-23, QA-26 |
| 14 Dictionary key normalization | 8 | DICT-10..DICT-18, POP-1 (shared apostrophe/hyphen sets), POP-11 (parts last first) |
| 15 Subtitle text encodings | 6 | SUB-1..SUB-7, SUB-14, ARCH-15, QA-22, QA-23 |
| 16 MVP persistence model | 9 | STORE-2..STORE-4, STORE-6..STORE-14, STORE-17, STORE-18 |
| 17 Error messages | 10 | ERR-1..ERR-17, OPEN-2, OPEN-4..OPEN-7, PLAY-19, SUB-12, DICT-8, DICT-9, DICT-20, DICT-24, POP-13, STORE-15, STORE-16, STORE-19, Appendix A |
| 18 Build, hosting, installation | 12 | BUILD-1..BUILD-23, UI-4 |
| 19 Spec shape | 2 | Shape of the document (sections, IDs, wording, Rationale lines, section 14 content). No normative rule: sections 1, 2 and 15 hold no rules by its decision. |
| 20 Testing strategy | 13 | QA-1..QA-6, QA-8..QA-25, QA-28 |
| 21 Irregular forms and compounds | 8 | DICT-19, SEAM-7 |
| 22 Code quality tooling | 13 | QA-7, ARCH-20 (core tsconfig), ARCH-3/ARCH-6 (composition root outside UI, layer rules) |
| 23 Globals allowed in core | 3 | ARCH-11, ARCH-18..ARCH-23, BUILD-16 (3 s `blocked` wait in core), QA-3, STORE-5 (UUID v4 IDs) |
| 24 Video fingerprint rule | 4 | OPEN-8..OPEN-13, SEAM-8, QA-27 |
| 25 Subtitle parsing and active Cue lookup | 6 | SUB-8..SUB-27, SUB-35, PLAY-7, PLAY-18, QA-28, Appendix A ("subtitles too large", "subtitles partly skipped") |

Out-of-scope tickets 10 and 11 appear in section 15 only, with no rules.

### Replaced decisions

| Earlier ticket and what it said | Later ticket and what replaced it | Rules in force |
|---|---|---|
| 06: on Linux a same-name SRT next to the video loads automatically as track 1; none on Android | 08: a PWA cannot read a sibling file; the Open dialog takes several files and the SRT with the video's base name becomes Track 1. 17: exactly one video, other files ignored with a warning, Track 2 only via the Subtitles menu | OPEN-1..OPEN-4, PLAY-14 |
| 01: MVP feasible as a PWA only with Chromium on Linux and Android | 08: target browsers Chromium on Linux/Windows/macOS/Android plus Safari on iOS; map Out of scope: platforms other than Linux and Android are beyond the MVP | ARCH-2; other platforms as constraints in section 14 |
| 09: `FileAccess` with File System Access handles stored in IndexedDB on Chromium; Android choice left to ticket 11 | 16: no file handles in the MVP; Android and iOS use the always-re-pick `<input type=file multiple>`; desktop Chromium uses File System Access | STORE-14, SEAM-9 |
| 09: the Playback session saves its state when it closes | 16: App settings and track state written on every change; position every 5 s and on pause, seek, Stop, close, `visibilitychange` hidden | STORE-10, STORE-11 |
| 09: Video fingerprint = file size plus a hash of the start and end of the file | 24: rule v1 (`v1:<size>:<SHA-256 hex>`, 64 KiB ranges, whole file up to 128 KiB, lazy migration) | OPEN-8..OPEN-13 |
| 09: SQLite engine and VFS open; form-generation step open | 12: `@sqlite.org/sqlite-wasm` with `opfs-sahpool`; 13: own TypeScript affix expander | DICT-1..DICT-3, DICT-21 |
| 04: key = Unicode case fold plus NFC | 14: four-step `KeyNormalizer` v1 plus secondary key | DICT-10..DICT-13 |
| 04: lookup order includes `sdcv`-style case variants and per-language suffix stripping | 14: both dropped; order primary key, secondary key, apostrophe split, hyphen split | DICT-14..DICT-19 |
| 04: forms generated with Lucene `WordFormGenerator`/`Stemmer` (JVM) | 13: own TypeScript expander from `hunspell-reader`, forms only for the dictionary's own Headwords | DICT-21, DICT-22 |
| 05: French `l'homme` is one Word; elision stripping left to key normalization | 14: apostrophe split, parts last first | DICT-17, POP-11 |
| 05: dictionary read errors left to the error-pop-up question | 17: Tab dimmed with "Dictionary could not be read" and Retry; Worker restart once; damaged mark | POP-13, DICT-20 |
| 05: desktop panel anchored above the subtitle line | 06: for a Word of Track 2 the panel opens below its line; on Android Track 2 stays at the top while the sheet is open | POP-16, POP-18 |
| 06: Cue navigation rules assuming no overlaps | 25: reference Cue = latest-started Active Cue, else last ended; next = first start after t; seek to start + 1 ms | PLAY-7 |
| 06/07: remembering tracks, font size, speed, fps and offset per file left open | 16: Video state holds them; default font size per track in App settings | STORE-2..STORE-4 |
| 15: manual Subtitle encoding is track state; remembering left to 16; display left to 17 | 16: stored in Video state; 17: Notices and inline marks with "Change encoding" | STORE-4, SUB-7, SUB-14, ERR-10..ERR-12 |
| 20: 6 s Notice hide tested in `core` with controlled clocks | 23: the hide timer is UI; tested in UI component tests; `core` tests the 5 s save and 3 s `blocked` wait with a fake `Clock` | ERR-6, QA-3 |
| 18: the 3 s `blocked` wait (owner unspecified) | 23: the wait lives in `core` through `Clock` | BUILD-16 |
| 22: which globals `core` may use left open | 23: `Clock`, `IdGenerator`, `Hasher`, `PickedFile`, `Logger`, `TextDecoding`; ambient `AbortController`/`AbortSignal` only | ARCH-19..ARCH-23 |
| 13: Hunspell data supplied by the user or downloaded on demand by the app | 18 (later): requests only to the app's own origin, `connect-src 'self'`, no CDN; decided by the human: the user supplies the pair, no download | DICT-23, BUILD-6 |
| 16: `core` requests `navigator.storage.persist()`; 17: `core` checks `navigator.storage.estimate()` before an import | 23 (later): `core` reaches the environment only through interfaces `platform` implements; decided by the human: a new `StorageQuota` seam with `estimate()` and `persist()`, policy stays in `core` | ARCH-19, DICT-9, STORE-17 |
| 17: subtitle file not readable or unrecognized gives an error Notice | 25: adds "subtitles too large" (10 MiB) shown the same way, and "subtitles partly skipped" warning | SUB-10, SUB-12, SUB-18, ERR-11 |
| 15: zero Cues gives "unparsable subtitles" | 25: confirmed; skipped blocks with at least one Cue give "subtitles partly skipped" | SUB-14, SUB-18 |
| 09: Word splitting rules from 05; apostrophe/hyphen characters not listed | 14: the same character sets as the key function count as inner apostrophe and hyphen; 25: no-break space and direction marks separate Words | POP-1, POP-2 |

### Fresh-agent review

One review by a fresh agent compared the specification with tickets 01-25, the map, `GLOSSARY.md` and the ADRs. It found 16 mismatches, all verified against the text (one, the ARCH-21 `Why:`, only in part). The human decided each:

- Fixed as the tickets state:
  - POP-11 gave "last part first" to the hyphen split; it now points to the apostrophe split (DICT-17), and the display order of hyphen parts became an open question.
  - ERR-1 called the SUB-37 feedback "not a code", against ARCH-8; it is now "not a Notice and has no level".
  - Appendix A limited the "video cannot be opened" Notice to an open session; it is now always shown.
  - The "save file" seam of [Architecture seams for requirements beyond the MVP](09-architecture-seams.md) was missing from section 14; added with SEAM-14 (the MVP saves nothing).
  - DICT-16 had no MUST; DICT-10's apostrophe set broke its code span; ARCH-4 pointed to ARCH-20 instead of ARCH-21.
  - Glossary-avoided words "subtitle file" and "subtitle line" replaced by "SRT file" and "the line of its Cue".
  - The ARCH-21 `Why:` now gives the reason of [Globals allowed in core](23-core-allowed-globals.md).
  - BUILD-22 used MAY where the map left no choice; it is now MUST.
  - Reasoning inside SEAM-2 and SEAM-7 moved into `Why:` lines.
  - Section 1 and both appendices gained `Rationale:` lines.
  - "Cues past the end of the video never come up" from [Semantics of subtitle fps and offset for SRT](07-subtitle-fps-offset.md) added as SUB-38.
  - "import Worker" unified to "dictionary Worker".
- Decided by the human:
  - DICT-9 and STORE-17 called `navigator.storage` from `core`: a new `StorageQuota` seam (ARCH-19) with `estimate()` and `persist()`, implemented by `platform`; the policy stays in `core`.
  - Hunspell data: the user supplies the `.aff`/`.dic` pair; the app does not download it (DICT-23).
  - SUB-32 `Why:` keeps only "corrections are a time mapping over the kept bytes"; the invented second half is removed.

Interpretations made while writing, verified against the text and kept: ARCH-2 targets Linux and Android only (the map's Destination and Out of scope); DICT-6 gives the `term` table a secondary-key column (form rows carry the secondary key, [Dictionary key normalization](14-dictionary-key-normalization.md)).

### Map changes made by this resolution

- The 23 `OPEN QUESTION:` lines graduated into [Open questions of the MVP specification](27-mvp-spec-open-questions.md), blocked by this ticket; the map now ends when that ticket is resolved, so the map is not yet frozen.
