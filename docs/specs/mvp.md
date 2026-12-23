# Quinoa MVP specification

Status: draft for review. Last changed: 2026-12-23

## 1. Purpose and scope

This document specifies the minimum viable product (MVP) of Quinoa, a video player for learning foreign languages. It is the single source of truth for implementing the MVP. It is written for the agents that slice it into implementation work and implement it, with a human as reviewer.

The MVP:

- plays a local video file that the browser plays natively, picked through the system file dialog;
- shows up to two SRT Subtitle tracks at once, Track 1 at the bottom and Track 2 at the top, each with its own Subtitle encoding, Frame rate correction, Subtitle offset, font size and visibility;
- has the standard playback controls, fullscreen, playback speed from 0.5 to 2.0 and Cue navigation, with fixed keys in the desktop UI and panel buttons in both UIs;
- makes every Word of a shown Cue clickable and shows its translation in a Translation pop-up with one Tab per enabled StarDict dictionary, imported once into the app's own SQLite representation;
- remembers App settings and one Video state per Video fingerprint;
- reports errors and warnings at the object they belong to and as Notices;
- is a PWA served from one origin on its own domain, installable and fully usable offline after the first visit.

The MVP targets Chromium on Linux desktop and on Android, with a desktop UI and a mobile UI over shared logic. Other platforms and every feature beyond the MVP act only as constraints on the architecture (section 14). Section 15 lists what is out of scope.

Rationale: [Map: Quinoa MVP specification](../../.scratch/mvp/map.md), [ADR 0001](../adr/0001-pwa-stack.md), [Stack choice: PWA or Kotlin Multiplatform](../../.scratch/mvp/issues/08-stack-choice.md), [Player feature scope of the MVP](../../.scratch/mvp/issues/06-mvp-player-scope.md).

## 2. Conventions

- Domain terms are used as defined in the [glossary](../../GLOSSARY.md) and are not redefined here. They are capitalized as in the glossary (Subtitle track, Cue, Active Cue, Word, Tab, Notice, Video state and so on). Interface names in code font (`PlayerEngine`, `KeyNormalizer`) belong to this specification only.
- Every normative statement is a rule with a stable ID: a section prefix and a number (`SUB-12`). The prefixes are `ARCH-` (3), `OPEN-` (4), `PLAY-` (5), `SUB-` (6), `POP-` (7), `DICT-` (8), `STORE-` (9), `ERR-` (10), `UI-` (11), `BUILD-` (12), `QA-` (13) and `SEAM-` (14). Numbers only grow; they are never renumbered or reused. A removed rule stays as a line marked "withdrawn". Sections 1, 2 and 15 hold no rules.
- Rules are the acceptance criteria. Implementation tasks and tests refer to rules by ID.
- The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be interpreted as described in BCP 14 (RFC 2119, RFC 8174) when, and only when, they appear in all capitals. SHOULD and MAY appear only where the decisions behind this specification left a choice to the implementer.
- A rule carries no reasoning, except a one-line `Why:` on rules an implementer would be tempted to simplify. Each section ends with a `Rationale:` line linking the tickets and ADRs where its decisions were made; they are consulted only for the reasoning.
- `OPEN QUESTION:` marks a detail that no decision behind this specification settles. It is answered by changing this specification (a new rule ID, with the human's approval) before the affected code is written.
- Error codes are written as quoted labels (for example "unparsable subtitles"); each also has a stable id such as `sub.unparsable` (ERR-18), and both are listed in Appendix A. Commands are written by name and also have ids such as `play.toggle` (UI-10); both are listed in Appendix B.
- A gap or error found during implementation changes this specification first, then the code. History lives in git.

Rationale: [Shape and contents of the MVP specification](../../.scratch/mvp/issues/19-mvp-spec-shape.md).

## 3. Architecture

### Stack and target browsers

- **ARCH-1** Quinoa MUST be a PWA written in TypeScript, built with Vite, with Svelte UIs, playing video through the `<video>` element. It MUST NOT embed a webview.
- **ARCH-2** The MVP MUST work in Chromium (Chrome, Edge) on Linux desktop and on Android. Firefox and desktop Safari are not supported.
- **ARCH-3** The app MUST be one Vite app, not a monorepo, with the layers `core`, `platform`, `ui/shared`, `ui/desktop` and `ui/mobile`, and a composition root that lives outside the UI directories.

### Layers

- **ARCH-4** `core` MUST be plain TypeScript: the subtitle model, timing, Cue navigation, Word splitting, lookup policy, the code catalog, the command catalog and the interfaces of every seam. It MUST NOT import Svelte, any other layer, or use a DOM or Web API except as allowed by ARCH-21.
- **ARCH-5** `platform` MUST implement the `core` interfaces on Web APIs (`<video>`, IndexedDB, OPFS and SQLite, File System Access, `<input type=file>`, `TextDecoder`, `crypto`, the console). It MUST NOT import any UI layer.
- **ARCH-6** Dependencies MUST point towards `core`. The UI layers MUST NOT import `platform`. The composition root MUST be the only place that wires `platform` implementations into `core`.
- **ARCH-7** `core` MUST expose observable values through the Svelte store contract (an object with `subscribe`), implemented in `core` without importing Svelte. The UI MUST read them as stores and MUST change state only by calling `core` commands.
- **ARCH-8** `core` MUST NOT return human-readable text. Errors, warnings and on-screen feedback (such as the offset message of SUB-37) MUST be typed codes with parameters that the UI turns into text (UI-7).

### Seams specified for the MVP

- **ARCH-9** `PlayerEngine` (in `core`) MUST open a source, play, pause, seek, set speed, volume and mute; report time, duration, paused, ended and errors; list embedded text tracks; and say whether it can play a file. The `<video>` implementation MUST always return an empty list of embedded text tracks.
- **ARCH-10** The UI MUST hand the engine a container element, and the engine MUST create its own surface in it (`<video>` in the MVP). Subtitles MUST be drawn by Quinoa's own layer over that surface and MUST NOT use browser text tracks. Cue timing MUST read time only from the engine.
- **ARCH-11** The composition root MUST pick the engine per file; the `<video>` engine is the only one in the MVP. `core` MUST hand the engine only a `PickedFile` (ARCH-18); the `<video>` engine in `platform` takes the underlying `File` from its own `PickedFile` wrapper.
- **ARCH-12** The subtitle model in `core` MUST be format-neutral and immutable: a list of Cues with integer-millisecond start and end times, whose text is a sequence of styled runs with italic, bold, underline and colour. Properties for font and position MUST be addable later as further run properties that a run can lack, without changing existing ones.
- **ARCH-13** A subtitle parser registry in `core` MUST hold one module per format that recognizes its files by name or content and turns decoded text into the subtitle model. The MVP registers SRT only (SUB-9). Decoding bytes into text MUST be a separate step before the parser (SUB-1).
- **ARCH-14** Frame rate correction and Subtitle offset MUST be a per-track time mapping over the model, never a change of the model. A Subtitle track's style (font size in the MVP) MUST belong to the Subtitle track, not to its Cues.
- **ARCH-15** `TextDecoding` MUST decode bytes by an encoding label, strictly or not; `CharsetDetector` MUST turn bytes into ranked encoding labels. `platform` implements them on `TextDecoder` and the `chardet` package.
- **ARCH-16** `core` MUST keep a registry of Translation source types; the MVP registers only the "imported dictionary" type, and every enabled imported dictionary is its own Translation source. Each Translation source MUST declare what it translates (Words, sentences) and how its result is shown (inside its Tab, or as a button that opens a URL in a new browser tab).
- **ARCH-17** A translation request MUST carry the text, its kind (Word or sentence) and its context (the text of the Cue the Word came from). A lookup MUST be asynchronous and cancellable through an `AbortSignal`. A result MUST be one of: "not found", an error code, or a list of articles, each with its Headword, content type and body.
- **ARCH-18** `FileAccess` MUST let the user pick several files at once and return each as a `PickedFile` with `name`, `size` and `read(offset, length)` returning `Promise<Uint8Array>`. Video, SRT, dictionary and Hunspell files MUST be read through `read()`. The implementations are fixed in STORE-14.
- **ARCH-19** The time, randomness, hashing, storage quota and logging seams MUST be:
  - `Clock` with `now()` (milliseconds of Unix time) and `after(ms, callback)`, which returns a cancel function; `platform` implements it on `Date.now` and `setTimeout`/`clearTimeout`;
  - `IdGenerator` with `newId()` returning a UUID v4 string; `platform` implements it on `crypto.randomUUID()`;
  - `Hasher` with `digest(bytes)` returning `Promise<Uint8Array>` (SHA-256); `platform` implements it on `crypto.subtle.digest`;
  - `StorageQuota` with `estimate()` returning the origin's usage and quota in bytes and `persist()` returning whether storage is persisted; `platform` implements it on `navigator.storage.estimate()` and `navigator.storage.persist()`; when to call them is policy in `core` (DICT-9, STORE-17);
  - `Logger` taking a code, a level, parameters and a cause; `platform` implements it on the console (ERR-17).

### Allowed globals in `core`

- **ARCH-20** The `core` TypeScript project MUST use `lib: ["es2023"]` and `types: []`. `URL`, `structuredClone`, `queueMicrotask`, `EventTarget`, `performance`, `console`, `TextDecoder` and timers MUST NOT be available to `core`.
- **ARCH-21** A hand-written `globals.d.ts` in `core`, included only by the `core` project and never by the app project, MUST declare exactly `AbortController` (constructor, `signal`, `abort(reason?)`) and the instance members of `AbortSignal` (`aborted`, `reason`, `throwIfAborted()`, and `addEventListener`/`removeEventListener` for `"abort"` only), as a subset of lib.dom with no static members.
  Why: `AbortSignal.timeout` would bypass `Clock`, and the declarations are a subset of lib.dom, so the app project must not include the file or its declarations would conflict.
- **ARCH-22** ESLint MUST forbid `Date.now()`, `new Date()` without arguments and `Math.random()` in `core` files. `new Date(ms)` for formatting a known time stays allowed.
- **ARCH-23** `core` MUST cancel with `abort(reason)` and its own cancellation value and MUST recognize a cancelled operation by `signal.aborted`, never by inspecting a `DOMException`. When the signal fires, every cancellable `platform` implementation MUST reject with `signal.reason` and leave nothing behind. A cancellation MUST NOT be logged as an error.

### Workers

- **ARCH-24** Dictionary import and lookup MUST run in one dedicated dictionary Worker behind a `core` interface (DICT-1). Subtitle decoding, parsing and the Video fingerprint MUST run on the main thread (SUB-8, OPEN-9).

Rationale: [Stack choice: PWA or Kotlin Multiplatform](../../.scratch/mvp/issues/08-stack-choice.md), [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Globals allowed in core](../../.scratch/mvp/issues/23-core-allowed-globals.md), [Code quality tooling for the MVP](../../.scratch/mvp/issues/22-code-quality-tooling.md), [Subtitle text encodings in the MVP](../../.scratch/mvp/issues/15-subtitle-text-encodings.md), [Subtitle parsing and active Cue lookup](../../.scratch/mvp/issues/25-subtitle-parsing-cue-lookup.md), [ADR 0001](../adr/0001-pwa-stack.md); the Kotlin Multiplatform alternative that was not chosen: [Video playback options for Kotlin Multiplatform](../../.scratch/mvp/issues/02-kmp-video-playback.md), [Webview options for Kotlin Multiplatform](../../.scratch/mvp/issues/03-kmp-webview.md), [Can a PWA meet Quinoa's requirements on Linux and Android?](../../.scratch/mvp/issues/01-pwa-feasibility.md).

## 4. Opening a video

### The Open dialog

- **OPEN-1** The Open command MUST show one system file dialog that accepts several files at once (STORE-14).
- **OPEN-2** When the picked files contain no video or more than one video, the app MUST NOT open any of them, the current Playback session MUST stay as it is, and an error Notice "no single video picked" MUST be shown (Appendix A).
- **OPEN-3** When the picked files contain exactly one video, that video MUST open, and an SRT file among them whose base name equals the video's base name MUST become Track 1 (STORE-9 applies when the video has a Video state).
- **OPEN-4** Every other picked file (other SRT files, unknown files) MUST be ignored, with one warning Notice "picked files ignored" listing their names. Track 2 MUST be loadable only through the Subtitles menu (PLAY-14).
- **OPEN-14** A picked file MUST be a video exactly when its name ends, in any case, with a dot and one of the extensions `mp4`, `m4v`, `mov`, `webm`, `mkv`, `ogv`, `avi`, `wmv`, `flv`, `ts`, `m2ts`, `mts`, `mpg`, `mpeg` and `3gp`. The list MUST be a `core` constant. A listed file that the browser cannot play is handled by OPEN-7.
  Why: `PickedFile` has no MIME type, so a file is classified by its name only.
- **OPEN-15** The base-name comparison of OPEN-3 MUST ignore case. When several SRT files match, the one equal in case MUST win, otherwise the first by name in code-point order; the other matching files fall under OPEN-4.

### Opening

- **OPEN-5** Opening MUST succeed only when the engine has reported the video's metadata; an answer of `canPlayType` alone MUST NOT count as success.
- **OPEN-6** The current Playback session MUST close only after the new video has loaded (OPEN-5). Only one Playback session is open at a time.
- **OPEN-7** When the new video cannot be opened (format not supported by the browser, file not readable), the current Playback session MUST stay open, the SRT files picked with the video MUST be dropped, a Video state MUST NOT be created, and an error Notice "video cannot be opened" naming the file and the reason MUST be shown with an "Open file" action. With no Playback session open, the empty video area MUST show the same text inline with the same action.
- **OPEN-16** A video opened without a Video state MUST open paused at 0, as STORE-6 states for a video with a Video state.
- **OPEN-17** A video whose metadata has no picture that the browser can decode (for example HEVC with AAC sound, of which only the sound would play) MUST be handled by OPEN-7 as a format that the browser does not support.

### Video fingerprint

- **OPEN-8** `core` MUST compute the Video fingerprint by rule v1:
  - a file of at most 131,072 bytes (128 KiB), including an empty file: SHA-256 of the whole file, read once;
  - a larger file: SHA-256 of the first 65,536 bytes followed by the last 65,536 bytes, with no byte entering the hash twice;
  - the key is the string `v1:<size in bytes, decimal>:<SHA-256 as 64 lowercase hex characters>`; the size is not mixed into the hash and the hash is not truncated.
- **OPEN-9** The bytes MUST be read through `PickedFile.read()` and hashed through `Hasher.digest()` (ARCH-19), on the main thread, with no timeout, in parallel with opening the file in the `PlayerEngine`. Sizes and offsets MUST keep full precision for files above 4 GiB.
- **OPEN-10** The Playback session MUST accept commands (play, seek, loading tracks) only once the fingerprint is computed and the Video state is found and applied, or found missing.
  Why: an early play or seek would overwrite the remembered position.
- **OPEN-11** The rule version MUST be the key prefix. When a later rule version exists, `core` MUST compute the current key on opening and, on a miss, the keys of older versions; a Video state found under an older key MUST be moved to the current key. The MVP has only v1.
- **OPEN-12** When `PickedFile.read()` or `Hasher.digest()` rejects, the video MUST still open from 0, a Video state MUST NOT be loaded or written in that Playback session, and a warning "video state unavailable" MUST be reported. An engine error is handled by PLAY-19, not by this rule.
- **OPEN-13** Two different files with the same size and the same first and last 64 KiB share one Video state, and the same video with other bytes gets a new key; the MVP MUST NOT add protection against either.

Rationale: [Video fingerprint rule](../../.scratch/mvp/issues/24-video-fingerprint-rule.md), [Stack choice: PWA or Kotlin Multiplatform](../../.scratch/mvp/issues/08-stack-choice.md), [Error messages in the MVP](../../.scratch/mvp/issues/17-mvp-error-messages.md), [Globals allowed in core](../../.scratch/mvp/issues/23-core-allowed-globals.md), [MVP persistence model](../../.scratch/mvp/issues/16-mvp-persistence-model.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).

## 5. Player

### Controls

- **PLAY-1** The player MUST have a time slider showing the current time and the duration, play/pause, Stop, seek 5 s back and forward, volume with mute (PLAY-8), show/hide per Subtitle track, fullscreen, a Speed menu and a Subtitles menu.
- **PLAY-2** Stop MUST pause and return to the start; the video and its Subtitle tracks MUST stay open.
- **PLAY-3** Seek back and forward MUST move the position by 5 s.
- **PLAY-4** Playback speed MUST be one of the seven values 0.5, 0.75, 1.0, 1.25, 1.5, 1.75 and 2.0, chosen in the Speed menu or stepped with keys (Appendix B), with pitch preserved.
- **PLAY-20** A video without a Video state MUST open at speed 1.0; the speed is not carried over from other videos.
- **PLAY-21** Until the App settings hold a volume, the volume MUST be 1.0 and mute MUST be off.
- **PLAY-22** Speed down at 0.5 and speed up at 2.0 MUST do nothing; the speed MUST NOT wrap around.
- **PLAY-23** The volume keys MUST step the volume by 0.05, clamped to 0..1, with the result rounded to the step. Volume up while muted MUST unmute.
- **PLAY-5** Fullscreen MUST be available in both UIs through the Fullscreen API when the browser provides it; otherwise the fullscreen control and the F key do nothing visible (ERR-19). Subtitle tracks, the Translation pop-up and Notices MUST stay usable in fullscreen.
- **PLAY-6** On Android, orientation MUST follow the device and the system rotation lock; entering or leaving fullscreen MUST NOT change it.

### Cue navigation

- **PLAY-7** Cue navigation MUST follow Track 1, or Track 2 when Track 1 is not loaded or hidden, and MUST work on mapped times (SUB-24, SUB-25). With a reference Cue defined as the Active Cue with the latest start (the last Active Cue in model order) or, when no Cue is active, the last Cue that ended (largest mapped end at or before the current time, ties to the later in model order):
  - "start of the current Cue" MUST seek to the reference Cue, and MUST do nothing when there is none;
  - "previous Cue" MUST seek to the Cue before the reference Cue in model order;
  - "next Cue" MUST seek to the first Cue whose mapped start is after the current time;
  - Cues whose mapped end is at or before 0 MUST be skipped;
  - every seek MUST target the target Cue's mapped start plus 1 ms.
  Why: a floating-point round trip through `currentTime` in seconds otherwise lands before the Cue.

### Volume

- **PLAY-8** The desktop UI MUST have a volume control and a mute control. The mobile UI MUST have only a mute button; volume is left to the device's hardware keys.

### Control panel

- **PLAY-9** The control panel MUST have buttons for previous Cue, start of the current Cue, next Cue, and seek -5 s and +5 s, in both UIs.
- **PLAY-10** During playback the control panel MUST hide after 3 s without input. It MUST be shown again by moving the mouse in the desktop UI and by a tap on the video outside Words in the mobile UI. It MUST NOT hide while paused or while the Translation pop-up is open.
- **PLAY-11** While the control panel is visible, Track 1 MUST move above it, so the panel never covers clickable Words.
- **PLAY-12** The Speed menu MUST list the seven values of PLAY-4.
- **PLAY-13** The Subtitles menu MUST have, for each of Track 1 and Track 2: pick a file (replaces the current one), unload, show/hide, font size, the source and target frame rate lists, the Subtitle offset with -, + and reset buttons, and the Encoding item (SUB-5). Each item MUST work the same in both UIs.
- **PLAY-14** Loading a file into a track through the Subtitles menu MUST follow SUB-9 to SUB-14.

### Input

- **PLAY-15** The desktop UI MUST bind the fixed keys of Appendix B; the key table MUST NOT be editable in the MVP.
- **PLAY-16** Esc MUST close the Translation pop-up when it is open, otherwise close the open panel (the dictionary settings, Settings or the app menu), and otherwise leave fullscreen. Esc MUST NOT close Notices.
- **PLAY-17** The mobile UI MUST have no gestures on the video; a tap on a Word is a click (POP-9).

### Engine errors

- **PLAY-18** Time updates of the `<video>` engine MUST be reported on every animation frame during playback, by reading `currentTime`, and on `seeked`, `pause`, `play`, `ratechange` and `ended`; the frame loop MUST stop while paused.
  Why: `timeupdate` alone comes about every 250 ms, which is too coarse for subtitle timing.
- **PLAY-19** When the engine reports an error during playback (decode error, file no longer readable), the video MUST pause, the Playback session MUST stay open with its position kept, and the video area MUST show an inline error "playback failed" with "Retry" (reopen the same file at the current position) and "Open file". Subtitle tracks and menus MUST keep working. The error MUST go away after a successful Retry or when another video is opened.

Rationale: [Player feature scope of the MVP](../../.scratch/mvp/issues/06-mvp-player-scope.md), [Subtitle parsing and active Cue lookup](../../.scratch/mvp/issues/25-subtitle-parsing-cue-lookup.md), [Error messages in the MVP](../../.scratch/mvp/issues/17-mvp-error-messages.md), [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Build, hosting and installation of the PWA](../../.scratch/mvp/issues/18-build-hosting-installation.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).

## 6. Subtitle tracks

### Decoding

- **SUB-1** Every encoding of the WHATWG Encoding Standard MUST be accepted except `replacement` and `x-user-defined`.
- **SUB-2** The automatic Subtitle encoding choice MUST take the first step that succeeds:
  1. a UTF-8, UTF-16LE or UTF-16BE byte order mark selects that encoding, checked by Quinoa itself;
  2. strict UTF-8 (`fatal: true`), tried only when the bytes contain no `0x00`;
  3. the best-ranked candidate of `CharsetDetector` that `TextDecoding` supports;
  4. `windows-1252`.
  Why: `TextDecoder` does not sniff a byte order mark, and BOM-less UTF-16LE text passes strict UTF-8 as text full of NUL characters.
- **SUB-3** The chosen encoding MUST be decoded without `fatal`, so decoding never fails and invalid bytes become U+FFFD. The output MUST have no byte order mark and MUST be normalized to NFC; line endings MUST be left to the parser.
- **SUB-4** The decoding result MUST give the text, the encoding, how it was chosen (byte order mark, UTF-8, detector, fallback, manual) and whether the text contains U+FFFD. This policy MUST live in `core` over `TextDecoding` and `CharsetDetector`.
- **SUB-5** The Encoding item of each track MUST list "Auto" first, which runs the automatic choice again and clears a manual choice, then every accepted encoding grouped by script. The current encoding MUST be marked, and so MUST an automatic choice.
- **SUB-39** After "Auto", the Encoding item (SUB-5) MUST list these groups in this order, each with its encodings in this order; the group names are UI strings (UI-7):
  - Unicode: UTF-8, UTF-16LE, UTF-16BE;
  - Western European: windows-1252, ISO-8859-15, macintosh;
  - Central European: windows-1250, ISO-8859-2;
  - Cyrillic: windows-1251, KOI8-R, KOI8-U, ISO-8859-5, IBM866, x-mac-cyrillic;
  - Greek: windows-1253, ISO-8859-7;
  - Chinese Simplified: GBK, gb18030;
  - Chinese Traditional: Big5;
  - Japanese: Shift_JIS, EUC-JP, ISO-2022-JP;
  - Korean: EUC-KR;
  - Arabic: windows-1256, ISO-8859-6;
  - Baltic: windows-1257, ISO-8859-13, ISO-8859-4;
  - Celtic: ISO-8859-14;
  - Hebrew: windows-1255, ISO-8859-8-I, ISO-8859-8;
  - Nordic: ISO-8859-10;
  - Romanian: ISO-8859-16;
  - South European: ISO-8859-3;
  - Thai: windows-874;
  - Turkish: windows-1254;
  - Vietnamese: windows-1258.
- **SUB-6** A loaded track MUST keep its original bytes; a new Encoding choice MUST decode and parse them again without picking the file again. A manual choice MUST be part of the Subtitle track's state (STORE-4).
- **SUB-7** When the decoded text contains U+FFFD, the track MUST be loaded and shown and the warning "wrong encoding suspected" MUST be reported (Appendix A).

### Parsing

- **SUB-8** The SRT parser MUST be Quinoa's own, dependency-free, synchronous function in `core` from decoded text to the subtitle model, running on the main thread. It MUST never throw.
- **SUB-9** The parser registry MUST recognize as SRT a file whose name ends in `.srt` in any case, whatever its content, and a file with another or no extension when its automatically decoded text has at least one valid timing line (SUB-15).
- **SUB-10** An SRT file larger than 10 MiB, checked through `PickedFile.size` before reading, MUST be rejected with the error "subtitles too large". The limit MUST be a `core` constant with no setting.
- **SUB-11** The parsed model MUST NOT be cached in storage or between Playback sessions; every open and every Subtitle encoding change MUST decode and parse the stored bytes again. Changing Frame rate correction or Subtitle offset MUST NOT parse again.
  Why: the bytes are the only source, so parser fixes reach old tracks with no cache versioning.
- **SUB-12** When a picked SRT file cannot be read, is not recognized by any parser, or is too large (SUB-10), an error Notice MUST be shown and the track MUST NOT be replaced; a previous track in that place stays.
- **SUB-13** Loading a new file into a track MUST reset its Frame rate correction and Subtitle offset to the defaults (SUB-30), except as STORE-9 states.
- **SUB-14** When parsing gives zero Cues, the track MUST stay loaded but empty with its bytes kept, and the error "unparsable subtitles" MUST be reported (Appendix A).
- **SUB-15** A valid timing line MUST match `H:M:S[,.]ms --> H:M:S[,.]ms`, where:
  - each field has one or more digits, and minutes and seconds are 0 to 59;
  - a comma or a dot is accepted on each side independently;
  - milliseconds have 1 to 3 digits and are read as an integer (`,5` is 5 ms);
  - any spaces and tabs are allowed around `-->` and at the ends of the line;
  - text after the end time is ignored;
  - `->`, missing hours, missing milliseconds and a minus sign make the line broken.
- **SUB-16** Blocks MUST be split by timing lines:
  - line ends are CR, LF or CRLF; a line of only whitespace is blank; text lines are trimmed;
  - a Cue is a valid timing line and every line up to the next timing line; blank lines are dropped, and text after a blank line continues the same Cue;
  - a line of only digits before the next timing line (blank lines between allowed) is the next block's number, not text, unless it is the Cue's only text line;
  - a line that contains `-->`, or `->` between two times, and fails SUB-15 starts a broken block, which is skipped up to the next valid timing line and counted;
  - non-blank lines before the first timing line, other than a block number, count as one skipped block.
  Why: otherwise the text of a broken timing line is appended to the previous Cue.
- **SUB-17** A block whose end time is before its start time MUST be skipped and counted. These MUST be dropped silently (not counted): a Cue whose end equals its start; a valid timing line with no text, also when the text is empty after removing tags; a Cue equal to an earlier one in start, end and styled text, compared over all Cues after the sort, keeping the first in the file.
- **SUB-18** When at least one block was skipped and at least one Cue loaded, the warning "subtitles partly skipped" MUST be reported with the number of skipped blocks and the line number of the first.
- **SUB-19** Block numbers MUST be ignored and not kept. Cues MUST be ordered by a stable sort on start time, equal starts keeping file order. This model order MUST be the only order used by active Cue lookup, stacking and Cue navigation.
- **SUB-20** The tags `<i>`, `<b>`, `<u>` and their closing tags, in any case, MUST set italic, bold and underline through one counter per property, on while above 0: mis-nesting is tolerated, an extra closing tag is ignored, and an unclosed tag ends with the Cue. Style MUST carry across line breaks inside a Cue and reset for every Cue.
- **SUB-21** `<font color=…>` MUST push a colour on a stack and `</font>` MUST pop it. The colour is `#rrggbb`, `#rgb` or a CSS named colour, with or without quotes; an unknown value leaves the colour unchanged; `face` and `size` are ignored.
- **SUB-22** `<br>` and `<br/>` MUST be line breaks. `<s>` and every other tag-like `<name …>` or `</name>` MUST be removed with their text kept. A `<` that does not start a tag MUST stay as text. An ASS override block `{\…}` MUST be removed whole, `{\an8}` included; a `{` not followed by `\` MUST stay as text.
- **SUB-23** Entities MUST be decoded after the tags are parsed: `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&apos;`, `&nbsp;`, `&lrm;`, `&rlm;`, and numeric `&#…;` and `&#x…;`. Other entities MUST stay as text. `\N` and `\n` MUST be line breaks and `\h` a no-break space.

### Active Cues

- **SUB-24** Cue times MUST be kept as integer milliseconds from the file. The mapped time MUST be `t_video = t_srt × source / target + offset`, computed in double precision without rounding, where source and target are the Frame rate correction pair (SUB-28) and offset is the Subtitle offset (SUB-31).
- **SUB-25** A Cue MUST be an Active Cue at playback time `t` exactly when `mappedStart ≤ t < mappedEnd`. A Cue whose mapped end is at or before 0 is never active; a Cue that starts before 0 and ends after it is active from 0; Cues are never removed from the model by the mapping.
- **SUB-38** A Cue past the end of the video MUST NOT come up; it stays in the model and returns when the offset changes back.
- **SUB-26** Finding the Active Cues at a time MUST NOT scan all Cues of the track on every time update. The lookup SHOULD use an index built once per track after parsing: the Cues in model order with the running maximum of their end times, a binary search for the last Cue with `mappedStart ≤ t`, and a backward walk collecting Cues with `mappedEnd > t` while the mapped running maximum is greater than `t`.
- **SUB-27** Each Subtitle track in `core` MUST expose an observable ordered list of its Active Cues, recomputed on every time update, seek, change of Frame rate correction or Subtitle offset, track load or unload, and Subtitle encoding change. Subscribers MUST be notified only when the list changed. A hidden track MUST keep its list current.
  Why: the subtitle layer redraws and splits Words only when Cues change, so a clicked Word's highlight survives between frames.

### Frame rate correction and Subtitle offset

- **SUB-28** Each Subtitle track MUST have its own Frame rate correction: a source frame rate and a target frame rate, each picked by hand from 23.976, 24, 25, 29.97, 30, 50, 59.94 and 60, where 23.976, 29.97 and 59.94 are exactly 24000/1001, 30000/1001 and 60000/1001. The app MUST NOT read the video's frame rate from the engine.
- **SUB-29** Frame rate correction MUST apply before Subtitle offset; the offset is in video time and MUST NOT change when the frame rate pair changes.
- **SUB-30** By default Frame rate correction MUST be off (factor 1.0) and Subtitle offset 0.
- **SUB-31** Each Subtitle track MUST have its own Subtitle offset, stored in milliseconds, changed in steps of 100 ms, positive showing Cues later, with no range limit. It MUST be shown in seconds with one decimal and a sign (`+1.3 s`).
- **SUB-32** The SRT file MUST never be rewritten.
  Why: corrections are a time mapping over the kept bytes.
- **SUB-33** The desktop UI MUST change the offset with Z/X (-100/+100 ms) for Track 1 and Shift+Z/Shift+X for Track 2 (Appendix B); the frame rate has no keys.

### Placement and style

- **SUB-34** Track 1 MUST be shown at the bottom of the video and Track 2 at the top of the screen; positions MUST NOT be settable. Each track MUST be shown or hidden on its own; a hidden track MUST stay loaded.
- **SUB-35** All Active Cues of a track MUST be shown, stacked in model order: the earliest at the track's edge (bottom for Track 1, top for Track 2), later ones towards the centre of the video, with no limit on the stack. When an earlier Cue ends, the remaining ones MUST move towards the edge.
- **SUB-36** Font size MUST be set per track as a scale relative to the video height, so it looks the same in a window and in fullscreen. Colour, font and position MUST use the fixed defaults of SUB-41.
- **SUB-40** The font size MUST be the CSS font size as a percentage of the video height. The default MUST be 5% for both Track 1 and Track 2 (the initial default font size of STORE-2), the range 2% to 10% and the step 0.5%; the value MUST be shown as `5.0 %`. The default, range and step MUST be constants in `core`.
- **SUB-41** The fixed defaults of SUB-36 MUST be:
  - white text when no `<font color>` (SUB-21) applies, with a black outline of about 8% of the font size and no background box;
  - the font `system-ui, sans-serif`;
  - lines centred, at most 90% of the video width, with wrapping;
  - a distance of 5% of the video height from the track's edge, before the moves of PLAY-11, ERR-8 and POP-18;
  - for the hover and clicked-Word highlight of POP-15, a translucent background behind the Word.
- **SUB-37** Every change of Frame rate correction or Subtitle offset MUST apply at once and show an on-screen feedback message for 2 s (for example `Track 1 offset +0.3 s`), which is not a Notice (ERR-1).
- **SUB-42** The feedback message of SUB-37 MUST be shown in the centre of the video area in both UIs, one at a time. A new message MUST replace the shown one and restart its 2 s. The message MUST NOT take pointer or touch input.

Rationale: [Subtitle parsing and active Cue lookup](../../.scratch/mvp/issues/25-subtitle-parsing-cue-lookup.md), [Subtitle text encodings in the MVP](../../.scratch/mvp/issues/15-subtitle-text-encodings.md), [Semantics of subtitle fps and offset for SRT](../../.scratch/mvp/issues/07-subtitle-fps-offset.md), [Player feature scope of the MVP](../../.scratch/mvp/issues/06-mvp-player-scope.md), [Error messages in the MVP](../../.scratch/mvp/issues/17-mvp-error-messages.md), [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).

## 7. Clickable Words and Translation pop-up

### Words

- **POP-1** Word splitting MUST run in `core` over the run text of a Cue. A Word MUST be a run of letters and digits; an apostrophe or hyphen from the sets of DICT-10 between two such characters MUST NOT split it (`don't`, `mother-in-law`). Punctuation and whitespace MUST NOT be clickable. The em dash is not a hyphen.
- **POP-2** A line break inside a Cue MUST separate Words; Words hyphenated across lines MUST NOT be joined. A no-break space and the direction marks are neither letters nor digits, so they separate Words.
- **POP-3** Style runs MUST NOT split a Word; the lookup MUST get the text without tags.
- **POP-4** A Word made only of digits (`1999`) MUST NOT be clickable; a Word that mixes digits and letters (`4th`, `mp3`) MUST be clickable.
- **POP-5** Text of languages written without spaces MUST NOT be segmented in the MVP.
- **POP-20** For POP-1, letters MUST be `\p{L}` and digits `\p{N}`, so "only digits" in POP-4 means only `\p{N}`. A combining mark `\p{M}` MUST belong to the Word when it follows a Word character. ZWNJ U+200C and ZWJ U+200D between two Word characters MUST NOT split the Word.
- **POP-6** Both Subtitle tracks MUST be clickable the same way, with the same Word rules, Translation pop-up and dictionaries; clickability MUST NOT be switchable per track. There is no sentence button and no sentence translation in the MVP.

### Opening and playback

- **POP-7** A click on a Word MUST pause the video and open the Translation pop-up for it. The pop-up MUST open also when no dictionary has the Word.
- **POP-8** Closing the pop-up MUST resume playback only if the video was playing at the moment of the first click. A click on another Word while the pop-up is open MUST replace its content, cancel the running lookups (ARCH-17) and keep the original "was playing" state. When the user presses play or seeks while the pop-up is open, the pop-up MUST close and playback MUST NOT resume automatically.
- **POP-9** In the mobile UI a tap on a Word MUST be the click; there is no long press.

### Tabs

- **POP-10** The pop-up MUST show one Tab per enabled dictionary, named after its `bookname`, in the Tab order of the App settings (STORE-2), with no language matching. All Tabs MUST be shown; each Tab loads on its own; a Tab without a result MUST be dimmed; the pop-up MUST open on the first Tab with a result, and show "not found" on every Tab when none has one.
- **POP-11** The pop-up header MUST show the clicked Word as written in the Cue. When an article was found under a Headword that differs from the Word, the Tab MUST show that Headword above the article. When the lookup found several parts (DICT-17, DICT-18), the Tab MUST show every part that was found: the parts of the apostrophe split last part first, the parts of the hyphen split in text order.
- **POP-12** When no dictionary is imported, Words MUST stay clickable and the pop-up MUST show a message and a "connect a dictionary" button that opens the dictionary settings.
- **POP-21** When dictionaries are imported but none is enabled, Words MUST stay clickable and the pop-up MUST show the message "No dictionary is enabled" and a "Dictionary settings" button that opens the dictionary settings with the same command as the "connect a dictionary" button of POP-12 (`dict.open-settings`).
- **POP-13** A Tab whose lookup failed MUST be dimmed like a Tab without a result and show "Dictionary could not be read" with "Retry"; no Notice. When the dictionary pool is unavailable (STORE-19), the pop-up MUST show an inline error.

### Article rendering

- **POP-14** Articles MUST be rendered by their StarDict type:
  - `m`, `l`, `t`, `y` as plain text, `t` styled as phonetics;
  - `h`, `g`, `x` as formatted text in a limited subset (bold, italic, colour, paragraphs, lists) with no scripts and no external loads;
  - `k`, `w`, `n` as text with markup removed;
  - `W`, `P`, `r` not shown.
  Links to other words inside an article MUST be plain, non-clickable text.

### Desktop pop-up

- **POP-15** In the desktop UI, the Word under the pointer MUST be highlighted (no hover tooltip), and the clicked Word MUST stay highlighted while the pop-up is open.
- **POP-16** The desktop pop-up MUST be a panel anchored to the clicked Word, inside the video area, with a bounded size, a scrolling article and Tabs on top: above the line of its Cue for a Word of Track 1, below its line (towards the centre of the video) for a Word of Track 2. A click on another Word, also of the other track, MUST move it to that Word.
- **POP-22** The desktop panel MUST be as wide as min(400 px, 90% of the video area width). Its height MUST fit its content, but be at most 50% of the video area height and at most the space between the Cue's line and the area's edge on the side where the panel opens (POP-16). The article MUST scroll, and the panel MUST shift horizontally to stay inside the area.
- **POP-17** The desktop pop-up MUST close on Esc (PLAY-16), a click outside it, and its close button.

### Mobile pop-up

- **POP-18** In the mobile UI the pop-up MUST be a bottom sheet no taller than half the screen, with Tabs on top. While it is open, Track 1 MUST move above the sheet and stay clickable, with the clicked Word highlighted; Track 2 MUST stay at the top.
- **POP-19** The bottom sheet MUST close on a tap outside it, a swipe down, and the system Back action.

Rationale: [Clickable subtitle behavior in the MVP](../../.scratch/mvp/issues/05-clickable-subtitles-behavior.md), [Player feature scope of the MVP](../../.scratch/mvp/issues/06-mvp-player-scope.md), [Dictionary key normalization](../../.scratch/mvp/issues/14-dictionary-key-normalization.md), [Subtitle parsing and active Cue lookup](../../.scratch/mvp/issues/25-subtitle-parsing-cue-lookup.md), [Error messages in the MVP](../../.scratch/mvp/issues/17-mvp-error-messages.md), [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).

## 8. Dictionaries

### Worker and SQLite

- **DICT-1** Import and lookup MUST run in the dictionary Worker, using the official `@sqlite.org/sqlite-wasm` build directly as a library with the `opfs-sahpool` VFS, not the Worker1 or Promiser API. One pool MUST hold every dictionary, with one connection per dictionary file.
- **DICT-2** With several tabs of the app, exactly one tab's Worker MUST own the pool, chosen through a Web Lock; the other tabs MUST proxy their dictionary calls to the owner's Worker. When the owner tab closes, a new owner MUST be chosen through the same lock.
  Why: `opfs-sahpool` allows one instance per origin; a second tab fails to initialize it.
- **DICT-3** The pool MUST be initialized with `preserveOnInitFailure: true` and sized with `reserveMinimumCapacity`.
  Why: without it a failed initialization wipes every imported dictionary.

### Import

- **DICT-4** The user MUST pick a dictionary's files once; the app imports them into its own SQLite file, after which the original files are not needed. A `DictionaryImporter` per format MUST recognize its files among the picked ones and stream metadata and articles (Headwords, synonyms, content type, body) to one shared writer, which normalizes keys (DICT-10) and calls the form-generation step (DICT-21). The MVP has the StarDict importer only.
- **DICT-26** Dictionaries MUST be picked as files only, never as a folder, in both UIs, through `FileAccess` (ARCH-18). One pick MAY hold several dictionaries: a group is one `.ifo` plus the picked files whose base name, after removing one of the extensions `.ifo`, `.idx`, `.idx.gz`, `.idx.dz`, `.dict`, `.dict.dz`, `.syn`, `.syn.gz` and `.syn.dz` (DICT-5), equals the `.ifo`'s base name, ignoring case; when several files of one extension match, the one equal in case wins, otherwise the first by name in code-point order, as in OPEN-15. Files with these extensions that match no `.ifo` form a group of their own by base name. A group without `.ifo`, `.idx` or `.dict` MUST give "dictionary import failed" (reason: incomplete set). Other picked files, except the Hunspell files of DICT-30, MUST be ignored with the warning "picked files ignored" (the same code as OPEN-4).
- **DICT-5** The StarDict importer MUST read `.ifo` (UTF-8 `key=value`, with `version`, `bookname`, `wordcount` and `idxfilesize`), `.idx` with 32-bit offsets, or 64-bit offsets when `version=3.0.0` and `idxoffsetbits=64`, `.dict` or dictzip `.dict.dz`, and `.syn` when present. It MUST accept gzip or dictzip on `.idx` and `.syn`. It MUST read articles as typed fields or by a fixed `sametypesequence`, where lowercase types are `\0`-terminated and uppercase types are size-prefixed. Resources (`res/`, `res.rifo`/`.ridx`/`.rdic`) MUST NOT be imported in the MVP.
- **DICT-27** The supported `.ifo` `version` values MUST be exactly `2.4.2` and `3.0.0`, compared after trimming spaces; any other value, or a missing `version`, MUST give "unsupported version" under DICT-8.
- **DICT-6** Each dictionary MUST be one SQLite file with a `meta` table (the `.ifo` and the `KeyNormalizer` version), an `article` table (decompressed body and original StarDict type) and a `term` table (key, secondary key, article id, kind: Headword, `.syn` synonym or generated form) as a `WITHOUT ROWID` table keyed by `(key, article_id)`.
- **DICT-7** An import MUST write in one transaction with the journal off and `synchronous=OFF`, building indexes after the inserts. It MUST report progress and be cancellable (ARCH-23); a cancelled import MUST leave nothing behind and is not an error.
- **DICT-8** Each dictionary MUST be imported in full or not at all: on failure the partial SQLite file MUST be deleted. One dictionary's failure MUST NOT stop the others picked with it. Failures (no complete `.ifo`/`.idx`/`.dict` set, a damaged file, an unsupported version, storage full during the import) MUST give the error "dictionary import failed": an error Notice, and a row "Import failed: <reason>" in the dictionary settings with "Pick files again" and "Dismiss".
- **DICT-9** Before an import, `core` MUST check the free space through `StorageQuota.estimate()` (ARCH-19); when there is not enough space, the import MUST be refused before it starts with the error "not enough space".
- **DICT-28** For DICT-9, enough space MUST mean that the quota minus the usage from `StorageQuota.estimate()` is at least 4 times the sum of `PickedFile.size` of all dictionary and Hunspell files of the pick. The factor MUST be a `core` constant, to be checked against the QA-19 measurements. When there is not enough space, the whole pick MUST be refused before any import starts (ERR-20).
- **DICT-31** Importing a dictionary that is already imported (the same `bookname`, `wordcount` and `idxfilesize` in `.ifo`) MUST import into a new file and, only after success, replace the old dictionary, keeping its enablement and Tab place; on failure the old dictionary MUST stay untouched. "Pick files again" of a damaged dictionary (DICT-20) MUST work the same way.

### Key normalization

- **DICT-10** `KeyNormalizer` (in `core`, version 1) MUST compute the primary key of a text in this order:
  1. map the apostrophe variants `` ’ ‘ ʼ ´ ` ′ ＇ `` to `'` and the hyphen variants `‐ ‑ ‒ – − ﹣ －` to `-`, and remove the soft hyphen U+00AD;
  2. NFKC;
  3. full Unicode case folding (CaseFolding.txt statuses C and F, without the Turkish T mappings), then NFC;
  4. remove periods, and punctuation at either edge; spaces and parentheses stay.
  Why: step 1 comes before NFKC, which turns `´` into a space and a combining acute; `toLowerCase()` cannot make `ß` match `ss`.
- **DICT-11** The secondary key MUST be the primary key with combining marks removed (NFD, remove `\p{M}`, NFC).
- **DICT-12** The same function MUST be used for Headwords, `.syn` synonyms, generated forms and their bases, and the clicked Word. It MUST NOT depend on a language.
- **DICT-13** The `KeyNormalizer` version MUST be stored in the dictionary's `meta`. A dictionary whose version differs from the app's MUST be imported again before it is used.

### Lookup order

- **DICT-14** Each enabled dictionary (each Tab) MUST be searched with the steps DICT-15 to DICT-18 in order, stopping at the first step that finds anything.
- **DICT-15** Step 1, primary key. Results within the Tab MUST be ordered: a Headword identical to the Word including case, then other Headwords, then `.syn` synonyms, then generated forms.
- **DICT-16** Step 2, secondary key: when the primary key misses, the lookup MUST try the secondary key (DICT-11).
- **DICT-17** Step 3, apostrophe split: when the Word has an apostrophe, it MUST be cut at apostrophes, and every part of 2 or more letters MUST be looked up as a Word in its own right through all steps; every part found is shown, last part first (POP-11). Headwords that contain an apostrophe (`o'clock`, `don't`) are found at step 1 and never split.
- **DICT-18** Step 4, hyphen split: when the Word has a hyphen, the key with hyphens removed (`e-mail` to `email`) MUST be tried; when it finds anything, the Tab MUST show only that and the step stops, otherwise every part of 2 or more letters MUST be looked up and every part found MUST be shown in text order (POP-11).
- **DICT-19** The MVP MUST NOT add a lookup step for irregular forms or closed compounds: such a Word is found only when the dictionary has it as a Headword or `.syn` synonym, otherwise the Tab shows "not found" (POP-10). Case-variant lookup and per-language suffix stripping MUST NOT be added.
- **DICT-20** When the Worker crashes during a lookup, `core` MUST restart it once before reporting the error of POP-13; when the pool owner is lost, `core` MUST choose a new owner (DICT-2) before reporting it. A damaged dictionary file found during lookup MUST also be marked on its row in the dictionary settings ("Damaged, import again").

### Inflected forms

- **DICT-21** The form-generation step MUST expand a Hunspell `.aff`/`.dic` pair into form and base pairs in the dictionary Worker, with Quinoa's own TypeScript affix expander built from the rule engine of `hunspell-reader` without its Node imports. It MUST support `FLAG UTF-8`, `CIRCUMFIX`, `FULLSTRIP` and `COMPLEXPREFIXES`.
- **DICT-22** A form row MUST be written only when the base's primary key equals the primary key of a Headword of the same dictionary; it MUST point to all of that Headword's articles and carry the secondary key too. The number of forms per entry MUST be capped, and expansion MUST be skipped for dictionaries where it explodes.
- **DICT-29** At most 500 forms MUST be kept per `.dic` entry; extra ones MUST be dropped in generation order. Expansion explodes when the number of generated pairs exceeds 100 times the number of `.dic` entries processed, checked continuously after the first 1,000 entries; then expansion MUST stop, the form rows already written MUST be removed, and the dictionary MUST be imported without generated forms with the warning "hunspell data unusable" (reason: too many forms). 500, 100 and 1,000 MUST be `core` constants.
  Why: Hungarian measured about 1,060 forms per entry, Turkish about 81.
- **DICT-23** Hunspell data MUST NOT be bundled with the app; the user supplies the `.aff`/`.dic` pair. Downloading it on demand from another origin is excluded by BUILD-6.
- **DICT-30** Hunspell data MUST be supplied in the same pick as the dictionary files. `.aff` and `.dic` files MUST pair by base name, ignoring case, the one equal in case winning as in OPEN-15, and exactly one complete pair MUST apply to every dictionary of that pick. Several pairs or an incomplete pair MUST NOT be applied and MUST be listed in "picked files ignored", and the dictionaries MUST be imported without forms. Forms can be added later by importing the dictionary again (DICT-31).
- **DICT-24** Hunspell data that cannot be parsed MUST NOT stop the import: the dictionary MUST be imported without generated forms, with the warning "hunspell data unusable".

### Enablement and Tab order

- **DICT-25** The dictionary settings MUST list each imported dictionary, let the user enable or disable it, set its Tab order (STORE-2) and remove it (DICT-32). Every enabled dictionary is searched; a disabled one is not.
- **DICT-32** Each dictionary row in the dictionary settings MUST have a "Remove" action with its confirmation inside the row: the button turns into "Confirm remove", with no modal dialog (ERR-3). Removing MUST delete the dictionary's SQLite file and its App settings entry, cancel its running lookups, and make its Tab disappear.

Rationale: [StarDict format, parsers, and a fast lookup representation](../../.scratch/mvp/issues/04-stardict-format.md), [SQLite engine for dictionaries in the browser](../../.scratch/mvp/issues/12-sqlite-wasm-engine.md), [Inflected forms and Hunspell data in the browser](../../.scratch/mvp/issues/13-inflected-forms-hunspell.md), [Dictionary key normalization](../../.scratch/mvp/issues/14-dictionary-key-normalization.md), [Irregular forms and compounds in the MVP](../../.scratch/mvp/issues/21-irregular-forms-compounds.md), [Error messages in the MVP](../../.scratch/mvp/issues/17-mvp-error-messages.md), [Clickable subtitle behavior in the MVP](../../.scratch/mvp/issues/05-clickable-subtitles-behavior.md), [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Stack choice: PWA or Kotlin Multiplatform](../../.scratch/mvp/issues/08-stack-choice.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).

## 9. Persistence

### Records

- **STORE-1** App records MUST live in IndexedDB behind repository interfaces in `core`; imported dictionaries MUST be SQLite files in OPFS, opened only from the dictionary Worker (DICT-1). Every record MUST carry a schema version, with migrations from the first release.
- **STORE-2** App settings MUST be one record holding: the volume (desktop UI only) and mute; the UI choice (auto, desktop or mobile, auto by default, UI-2); for each imported dictionary, whether it is enabled and the place of its Tab; and the default font size of Track 1 and of Track 2, which is the size last chosen for that track and applies to a track of a video that has no Video state.
- **STORE-3** A Video state MUST be one record per Video fingerprint (OPEN-8) holding the playback speed, the position, and each loaded Subtitle track (STORE-4).
- **STORE-4** For each loaded Subtitle track a Video state MUST hold: the original SRT bytes and file name, its place (Track 1 or Track 2), its Frame rate correction, Subtitle offset, font size, manually chosen Subtitle encoding if any, and whether it is shown.
- **STORE-5** Every IndexedDB record MUST have a stable UUID from `IdGenerator`, a modification time from `Clock`, and a tombstone instead of a hard delete. Repositories MUST be able to return changes after a cursor and accept external changes.

### Restoring

- **STORE-6** A video that has a Video state MUST open paused at the remembered position, without a question; when its last Playback session reached `ended` from the engine, it MUST open at 0. There is no threshold before the end.
- **STORE-7** Remembered tracks MUST be rebuilt from the stored bytes, decoded with the manual Subtitle encoding when one was chosen, and parsed again (SUB-11); a remembered track never needs its file.
- **STORE-8** A track rebuilt from a Video state MUST show its problems only as inline marks, with no Notice.
- **STORE-9** An SRT picked together with the video (OPEN-3) MUST replace the remembered Track 1 with its state reset (SUB-13), unless its bytes equal the remembered track's bytes, in which case the remembered track and its state stay. A remembered Track 2 MUST stay when no file is picked for it.

### Writing

- **STORE-10** App settings and a track's state MUST be written at once on every change; loading and unloading a track count as changes. Unloading a track MUST remove it and its bytes from the Video state.
- **STORE-11** The position MUST be written every 5 s during playback, scheduled through `Clock.after` and rescheduled after each write, and on pause, seek, Stop, closing the Playback session and `visibilitychange` to `hidden`.
  Why: a closed or killed tab can end without running a closing write.
- **STORE-12** Each Playback session MUST write the whole Video state record, and the last writer MUST win; an open session MUST NOT pick up another tab's changes. App settings MUST work the same way.
- **STORE-13** Video states MUST NOT be removed in the MVP. A later removal MUST delete the bytes and turn the record into a tombstone.

### Files

- **STORE-14** The MVP MUST NOT store file handles. Desktop Chromium MUST implement `FileAccess` with File System Access; Android MUST use the always-re-pick implementation on `<input type=file multiple>`. A Video state MUST be found only by the Video fingerprint of the picked file.

### Failures

- **STORE-15** When a write to IndexedDB fails, the error "state not saved" MUST be reported; the first failure gives an error Notice, further failures are only logged until a write succeeds, and after that the next failure gives a Notice again (ERR-9). A `QuotaExceededError` MUST be shown as "storage full". The next regular write is the retry; there is no Retry action.
- **STORE-16** When IndexedDB does not open (for example, a failed schema migration), the player MUST work without saving and show one error Notice "Settings and progress will not be saved".

### Persistent storage

- **STORE-17** `core` MUST request persistent storage through `StorageQuota.persist()` (ARCH-19) before the first dictionary import, at every start until storage is persisted, and after `appinstalled` (BUILD-20).
- **STORE-18** While storage is not persisted, the dictionary settings MUST show the inline warning "storage not persisted" that the data can be deleted, with a hint to install the app and the Install button (BUILD-19). A warning Notice MUST be shown only when the request made before an import is denied, and the import goes on. A denial at start MUST NOT give a Notice.
- **STORE-19** When the dictionary pool does not open, dictionaries MUST be unavailable, with the inline error "dictionaries unavailable" in the dictionary settings and in the Translation pop-up, and the pool MUST NOT be wiped (DICT-3).

Rationale: [MVP persistence model](../../.scratch/mvp/issues/16-mvp-persistence-model.md), [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Error messages in the MVP](../../.scratch/mvp/issues/17-mvp-error-messages.md), [Globals allowed in core](../../.scratch/mvp/issues/23-core-allowed-globals.md), [SQLite engine for dictionaries in the browser](../../.scratch/mvp/issues/12-sqlite-wasm-engine.md), [ADR 0002](../adr/0002-own-domain-origin.md).

## 10. Errors and Notices

### Codes and levels

- **ERR-1** Every error, warning and log-only event MUST be a typed code in `core` with a level: error (the action failed or its result is unusable), warning (the action was done but its result can be wrong), or log-only (never shown). The on-screen feedback of SUB-37 is a separate channel: it is not a Notice and has no level.
- **ERR-2** `core` MUST keep a code catalog as data: for each code its level, whether it gives a Notice, its inline surface, and its actions as command ids of the command catalog (UI-8). Appendix A lists the MVP codes.
- **ERR-18** A code identifier MUST be a string `<area>.<kebab-name>`, where the area is one of `open`, `play`, `sub`, `dict`, `store`, `app` and `build`. Identifiers MUST be stable and never reused. The quoted labels in this specification only name the codes; Appendix A gives both.

### Surfaces

- **ERR-3** A code MUST be shown inline, a Notice, or both, as Appendix A states. There MUST be no modal dialogs.
- **ERR-4** An inline code MUST be part of the observable state of its object (Subtitle track, dictionary, Tab, engine) and MUST be shown at that object for as long as the object is in that state: the track's row in the Subtitles menu, the dictionary's row in the dictionary settings, a Tab, or the video area. An inline mark MUST go away when its cause is removed.
- **ERR-5** Notices MUST be an observable queue in `core`. A repeat of a shown code with the same parameters MUST NOT be added again. At most 3 Notices MUST be visible, the newest on top.
- **ERR-6** A warning Notice MUST hide itself after 6 s, except "close other windows" and "new version available", which are the only warnings that do not hide after 6 s (ERR-20); the timer MUST stop while the pointer is over it. An error Notice MUST stay until it is closed with its × button or one of its actions is used. A Notice whose cause is gone (for example, its track was unloaded) MUST hide itself. The hide timer and the layout MUST live in `ui/desktop` and `ui/mobile`.
- **ERR-7** Notices MUST NOT pause the video; only an engine error does (PLAY-19).
- **ERR-8** In the desktop UI Notices MUST be a stack in the top right corner of the video area. In the mobile UI they MUST be a full-width stack at the top, and a sideways swipe MUST close a Notice. While a Notice is shown, Track 2 MUST move below the stack, so Notices never cover clickable Words.
- **ERR-9** For codes with the once-per-series rule ("state not saved", "unexpected error"), the queue MUST show a Notice for the first failure, only log further failures until the operation succeeds again, and then show a Notice for the next failure.

### Subtitle track codes

- **ERR-10** "unparsable subtitles" (SUB-14) MUST give an error Notice and an inline mark on the track's row with "Change encoding" and "Unload".
- **ERR-11** "wrong encoding suspected" (SUB-7) and "subtitles partly skipped" (SUB-18) MUST each give a warning Notice and an inline mark on the track's row with "Change encoding".
- **ERR-12** "Change encoding" MUST open that track's Encoding item (SUB-5).

### Start and unexpected failures

- **ERR-13** At start, the browser MUST be checked by detecting the APIs Quinoa needs, not by the User-Agent. When one is missing, the app MUST NOT start and MUST show a static page listing the supported browsers.
- **ERR-19** At start the app MUST NOT start (static page of ERR-13) when any of these is missing: `WebAssembly`; `Worker`; OPFS (`navigator.storage.getDirectory`) with `createSyncAccessHandle` on file handles; `navigator.locks`; `indexedDB`; `crypto.subtle.digest` and `crypto.randomUUID`; `navigator.storage.estimate` and `navigator.storage.persist`; `TextDecoder` accepting a legacy label such as `windows-1251`; `navigator.serviceWorker`. A missing `showOpenFilePicker` (the `<input>` implementation of STORE-14 is used), a missing Fullscreen API (the fullscreen control is hidden) and a missing `beforeinstallprompt` (BUILD-19) MUST NOT block start. A test MUST check that every check passes in Chrome; the exact detection expressions are confirmed by that test.
- **ERR-14** Global handlers MUST turn an exception without a typed code, an `unhandledrejection` and an error in a Worker outside its handlers into the code "unexpected error", with the full stack in the log. It MUST give one error Notice "Something went wrong" with "Reload" per series (ERR-9), and the app MUST keep running.
- **ERR-15** "Reload" of ERR-14 MUST save the position before reloading.
- **ERR-21** An "unexpected error" has no operation of its own, so its series (ERR-9) MUST end when a command of the command catalog (UI-8), run after the failure, completes without an exception.

### Text and log

- **ERR-16** The text of a code MUST be one sentence about what happened, naming the object (the file, Track 1 or Track 2, the dictionary by its `bookname`), and, when useful, a second sentence about what to do; actions MUST be buttons. Browser error codes, stacks and internal names MUST go only to the log.
- **ERR-17** Every code, shown or not, MUST be logged through `Logger` with its code, level, parameters and cause. The MVP `Logger` MUST write to the console only and MUST NOT send anything anywhere; there is no log view in the app.
- **ERR-20** Five codes MUST have these levels and surfaces:
  - "video state unavailable" (OPEN-12): warning; a Notice that hides after 6 s; no inline surface; no actions;
  - "not enough space" (DICT-9, DICT-28): error; a Notice naming the needed and the free space in MB; no inline surface, because no row exists yet; no actions; the whole pick is refused;
  - "hunspell data unusable" (DICT-24, DICT-29): warning; a Notice naming the dictionary and the reason; and an inline note "Imported without word forms" on the dictionary's row until the dictionary is imported again;
  - "close other windows" (BUILD-16): warning without auto-hide; a Notice that hides itself once `opened` is reported;
  - "new version available" (BUILD-12): warning without auto-hide; a Notice with Reload.

Rationale: [Error messages in the MVP](../../.scratch/mvp/issues/17-mvp-error-messages.md), [Globals allowed in core](../../.scratch/mvp/issues/23-core-allowed-globals.md), [Subtitle text encodings in the MVP](../../.scratch/mvp/issues/15-subtitle-text-encodings.md), [Subtitle parsing and active Cue lookup](../../.scratch/mvp/issues/25-subtitle-parsing-cue-lookup.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).

## 11. UI

- **UI-1** The app MUST have two UIs, desktop (mouse and keyboard, `ui/desktop`) and mobile (touch, `ui/mobile`), with their own screens and input over the same `core` and `ui/shared`. Both MUST ship in one build on one origin, and each UI MUST be loaded by a dynamic import.
- **UI-2** At startup the composition root MUST pick the mobile UI when the primary pointer is coarse (`pointer: coarse`) and the desktop UI otherwise, unless the UI choice of the App settings (STORE-2) is desktop or mobile.
- **UI-3** The settings MUST offer the UI choice Auto, Desktop and Mobile.
- **UI-4** The About view MUST show the build version (BUILD-23); the items of the app menu are those of UI-9.
- **UI-9** In both UIs the control panel MUST have an Open button, and the empty video area an "Open file" button. In both UIs the control panel, and a corner of the empty video area, MUST have an app menu button; the app menu MUST have the items Open file, Dictionaries (the dictionary settings), Settings (the UI choice of UI-3), Install (BUILD-19) and About (UI-4). The dictionary settings MUST be a panel over the video in the desktop UI and a full-screen view with Back in the mobile UI; opening them MUST NOT pause the video or close the Playback session.
- **UI-5** Both UIs MUST bind panel buttons and keys to commands by command id (UI-8); a click or tap on a Word is handled by the subtitle layer, not by a binding.
- **UI-6** Bindings MUST be data: one table from input event to command id for the desktop UI and one for the mobile UI, resolved in `ui/desktop` and `ui/mobile`. In the MVP the tables are the fixed defaults of Appendix B and MUST NOT be editable or persisted.
- **UI-7** Every UI string MUST come from a message catalog in `ui/shared`, by key with parameters, never from markup. The MVP MUST ship English only, with no language switch.
- **UI-8** `core` MUST define a catalog of commands with ids (Appendix B); panel buttons, keys and the actions of codes MUST invoke commands by id.
- **UI-10** Command ids MUST use the same format as code identifiers, `<area>.<kebab-name>`, with areas such as `play`, `cue`, `sub`, `pop`, `dict` and `app`. A command that acts on a track or takes a step MUST get its arguments from the binding table (for example Z calls `sub.offset-step` with `{track: 1, ms: -100}`). Appendix B lists the ids and arguments.
- **UI-11** The visual design MUST be:
  - a dark theme only;
  - the manifest `theme_color` and `background_color` both `#000000` (these are not among the values frozen by BUILD-17);
  - the UI font `system-ui, sans-serif`;
  - UI text contrast at least WCAG 2.2 level AA;
  - touch targets in the mobile UI at least 48×48 CSS px;
  - icons bundled with the app (BUILD-6).
  Everything else in the visual design SHOULD be chosen by the implementer.

Rationale: [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Player feature scope of the MVP](../../.scratch/mvp/issues/06-mvp-player-scope.md), [MVP persistence model](../../.scratch/mvp/issues/16-mvp-persistence-model.md), [Build, hosting and installation of the PWA](../../.scratch/mvp/issues/18-build-hosting-installation.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).

## 12. Build, hosting, offline, installation, updates

### Origin and hosting

- **BUILD-1** The app MUST be public, with no access control and no backend; all user data stays on the device.
- **BUILD-2** The app MUST be served from an origin on a domain the project owns (a subdomain such as `app.example.com`), never from a hosting provider's subdomain, and that origin MUST NOT change for the app's whole life. The concrete domain name is not part of this specification.
  Why: IndexedDB, OPFS, the precache and the `persist()` grant are bound to the origin and cannot move.
- **BUILD-3** The hosting provider is not fixed: any static host MAY be used that serves HTTPS and custom response headers and meets BUILD-4 and BUILD-5.
- **BUILD-4** HTML, Worker scripts and the service worker script MUST be served with the header `Content-Security-Policy` holding `default-src 'self'`, `script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self'`, `connect-src 'self'` and `media-src 'self' blob:`, with the exact directive set confirmed by QA-13. Why: a `<meta>` CSP does not cover Workers, WebAssembly is blocked without `'wasm-unsafe-eval'`, and a picked video reaches `<video>` only as a `blob:` URL.
- **BUILD-5** HTML, the service worker script and the manifest MUST be served with `Cache-Control: no-cache`, and `.wasm` with `Content-Type: application/wasm`. The app MUST NOT depend on COOP or COEP headers.
  Why: `opfs-sahpool` needs no cross-origin isolation.
- **BUILD-6** The app MUST make requests only to its own origin: no analytics, no error reporting service, no CDN; fonts, icons and libraries MUST be bundled.

### Offline and service worker

- **BUILD-7** After the first visit the whole app MUST work with no network: both UIs, all Workers, `sqlite3.wasm`, fonts, icons and the manifest. A network feature added later MUST fail with a typed code without breaking the rest.
- **BUILD-8** The service worker MUST be generated by `vite-plugin-pwa` with the `generateSW` strategy and no runtime caches, with `globPatterns` set explicitly (js, css, html, wasm, fonts, icons, manifest).
- **BUILD-9** The build MUST fail when an output file is left out of the precache.
  Why: the default only warns, and files over the size limit are skipped.

### Updates

- **BUILD-10** The service worker MUST register with `registerType: 'prompt'`.
- **BUILD-11** The app MUST check for a new version only at launch, through the browser's own check on navigation, with no periodic `registration.update()`.
- **BUILD-12** When a new version is installed and waiting, the app MUST show the Notice "New version available" with a Reload action and no auto-hide; when a video is open, the Notice MUST say that the video will have to be picked again.
- **BUILD-13** Reload MUST save the tab's Video state and activate the waiting service worker; every tab MUST save its state and reload on `controllerchange`.
- **BUILD-14** An old tab that gets `versionchange` from IndexedDB MUST save its Video state, close its connection and reload at once.
- **BUILD-15** `VersionError` in an old tab and `vite:preloadError` MUST each reload the tab.
- **BUILD-16** When the new version's IndexedDB `open()` gets `blocked`, the storage implementation in `platform` MUST report `blocked`, and `core` MUST wait 3 s through `Clock` and then queue the Notice "Close other Quinoa windows", unless `opened` was reported first.

### Manifest and installation

- **BUILD-17** The manifest MUST be one file at a constant path with no hash in its name, with `id`, `start_url` and `scope` all `/`, `name` and `short_name` "Quinoa", icons of 192 and 512 px and a maskable 512 px icon, `display: standalone` and no `orientation`. These values MUST NOT change after the first release.
  Why: Chrome tells installed apps apart by `id`, and moving the manifest can stop updates on Android.
- **BUILD-18** The manifest MUST NOT declare `file_handlers` in the MVP.
- **BUILD-19** The browser's own install prompt MUST be suppressed (`beforeinstallprompt` with `preventDefault()`); an Install button in the app menu and in the "storage not persisted" warning (STORE-18) MUST call `prompt()` on the stored event. The button MUST be shown only after `beforeinstallprompt` has fired. The app MUST NOT show an install invitation on its own.
- **BUILD-20** After `appinstalled` the app MUST request `persist()` again (STORE-17).

### Build and deploy

- **BUILD-21** `vite build` MUST produce a fully static directory with the app, the service worker, the manifest and the header configuration of the chosen host, from one header file in the repository.
- **BUILD-22** CI MUST deploy production automatically from `main` after the gate of QA-8 passes, with the exact artifact that passed it. Each branch MUST get a preview on a separate origin where the host supports it; a preview's data is apart from production.
- **BUILD-23** The build version (commit hash) MUST be shown in About and logged to the console.

Rationale: [Build, hosting and installation of the PWA](../../.scratch/mvp/issues/18-build-hosting-installation.md), [SQLite engine for dictionaries in the browser](../../.scratch/mvp/issues/12-sqlite-wasm-engine.md), [Globals allowed in core](../../.scratch/mvp/issues/23-core-allowed-globals.md), [ADR 0002](../adr/0002-own-domain-origin.md).

## 13. Quality

### Test levels and tools

- **QA-1** Tests MUST be on four levels: `core` unit tests in Node with fakes only for seam interfaces; `platform` integration tests in a real browser with no mocks of Web APIs (real Workers, IndexedDB, OPFS, sqlite-wasm, `TextDecoder`, `<video>`); Svelte component tests of both UIs in a browser with the real `core` and a fake `platform`; and end-to-end tests on the built production app with its service worker.
- **QA-2** Every `platform` implementation MUST pass a contract suite for its `core` interface, and the same suite MUST check the fakes the unit tests use. Every cancellable seam's suite MUST check ARCH-23.
- **QA-3** Timer-driven `core` behavior (the 5 s position write, the 3 s `blocked` wait) MUST be tested with a fake `Clock` that advances `now()` and timers together. The 6 s Notice hide MUST be tested in the UI component tests.
- **QA-4** Tools MUST be installed through pnpm: Vitest 5 with one config of `projects` (`core` in Node; `platform` and UI in Browser Mode through `@vitest/browser-playwright`; components rendered with `vitest-browser-svelte`), and Playwright Test for end-to-end tests. If Vitest Browser Mode cannot run a Worker with OPFS and sqlite-wasm, the `platform` tests MUST move to Playwright Test.
- **QA-5** Every browser test MUST run in Chrome; CI MUST use Playwright's `chrome` channel (branded Google Chrome stable). The channel MUST be configurable, and the bundled Chromium MAY be used locally. A test MUST pin the expected `canPlayType` answers and the playback of every video fixture.
- **QA-6** A WebKit project (Playwright WebKit on Linux) MUST additionally run only the SRT decoding and automatic encoding tests and the `canPlayType` and `<video>` error tests.

### Tooling

- **QA-7** The gate MUST use: Prettier 3 with `prettier-plugin-svelte` 4; ESLint 10 flat config with typescript-eslint as parser and `eslint-plugin-svelte`, syntactic rules only; `svelte-check` on the app project and `tsc --noEmit` on separate `core`, `worker` (QA-29) and scripts projects; TypeScript 6.0.x; dependency-cruiser `forbidden` rules for: `core` imports no other layer and no `svelte`, the UI never imports `platform`, `platform` imports no UI, Worker code follows QA-29, scripts import no application code; Node 24.12 or later. The scripts project MUST set `erasableSyntaxOnly`, `verbatimModuleSyntax` and `module: nodenext`; `erasableSyntaxOnly` MAY sit in the shared base config.
- **QA-29** Worker files MUST be type-checked by a separate `worker` TypeScript project with `lib: ["es2023", "webworker"]`, covering the Worker entry files and what they import, run with `tsc --noEmit`. The app project (DOM) MUST exclude these files. dependency-cruiser MUST forbid Worker code from importing the UI layers and the DOM-dependent parts of `platform`.
  Why: lib `DOM` and lib `WebWorker` conflict in one project (`self`, `onerror`).

### CI gate

- **QA-8** CI MUST run the gate on every push and before every production deploy of `main`: format check, linter, dependency-cruiser, the type checks of QA-7, all four test levels, the production build, end-to-end tests on that build, and the Android emulator smoke suite (QA-15). Any failure MUST block the deploy.
- **QA-9** `core` coverage MUST gate the deploy at 100% of functions and 90% of branches, with thresholds in configuration. `platform` coverage MUST be reported only; UI and end-to-end tests are not measured.

### End-to-end checks

- **QA-10** End-to-end tests MUST run against a test server that sends the production headers from the same header file as BUILD-21. A test MUST fail on any `securitypolicyviolation` event and on any console error.
- **QA-11** An end-to-end test MUST check that after the first launch both UIs, the Worker and a dictionary work offline.
- **QA-12** The update flow MUST be tested with two builds A and B, B with a different build version and a higher IndexedDB schema version: the server serves A while one or two tabs open, then B; the test checks the Reload Notice (BUILD-12), an old tab on `versionchange` (BUILD-14), `blocked` showing "Close other Quinoa windows" after 3 s (BUILD-16), and `VersionError`; `vite:preloadError` is caused by removing A's chunks before a lazy UI load.
- **QA-13** BUILD-4 and BUILD-9 and the Vite settings `worker.format: 'es'` and `optimizeDeps.exclude` for `@sqlite.org/sqlite-wasm` count as confirmed when QA-10 and QA-11 pass and the build passes BUILD-9.
- **QA-14** End-to-end tests in Chrome on Linux MUST run in a desktop project (mouse, keyboard, fullscreen, Cue and Z/X keys) and a mobile project (touch and a mobile viewport: bottom sheet, Cue panel buttons, `<input>` for files), sharing scenarios where behavior is shared. A separate test MUST check UI-2 and UI-3. If Playwright does not emulate `pointer: coarse`, the mobile project MUST pick the UI through the setting.

### Android

- **QA-15** In CI, an Android emulator (android-emulator-runner) MUST run an end-to-end smoke suite in Chrome on the same build through Playwright's `_android`, covering: the mobile UI choice, opening a video and an SRT through `<input>`, a dictionary import in the Worker into OPFS and SQLite, a Word click and the bottom sheet, and offline after the first launch.
- **QA-16** A release checklist in the repository MUST cover what automation does not: installing and running as an installed app, fullscreen, gestures, and the import speed of a large dictionary on a real device. Manual testing on a device during development uses the branch preview over HTTPS with Chrome remote debugging.

### Isolation

- **QA-17** Each `platform` test MUST use its own IndexedDB database name, OPFS directory and sahpool pool name and remove them afterwards; these names MUST be parameters of the implementations with the app's values as defaults. Test files that hold the pool MUST run one after another. Each end-to-end test MUST get a fresh browser context (persistent for OPFS in WebKit).
- **QA-18** Multi-tab behavior MUST be tested end to end with two pages of one context: pool owner election, proxying to the owner, re-election when the owner tab closes (DICT-2), and last writer wins (STORE-12).

### Performance

- **QA-19** A browser benchmark suite MUST measure dictionary import including form expansion, lookup on a Word click, and parsing of a long SRT, on a large synthetic dictionary generated before the run (size as a parameter, not committed). It MUST run in CI on Linux and in the Android emulator, publish a report and not block the deploy. Budgets MUST live in configuration and raise a warning when exceeded; their numbers are set from the first measurements.

### Test data

- **QA-20** Only the project's own data MUST be committed as test data; nothing third-party.
- **QA-21** Fixture generator scripts MUST be TypeScript run directly by Node type stripping through `pnpm run`, with the minimum Node version in `package.json` `engines`, and MUST NOT import application code.
- **QA-22** SRT fixtures MUST be generated from UTF-8 texts written for the project (Czech and Polish, Russian, French and German, Japanese, Simplified and Traditional Chinese, Korean), each in a short (1 to 3 Cues) and an ordinary (hundreds of Cues) length, encoded with the dev dependency `iconv-lite` into UTF-8 and UTF-16 with and without a byte order mark, windows-1250, windows-1251, windows-1252, KOI8-R, Shift_JIS, GBK, Big5 and EUC-KR; the generator MUST decode each written file with `TextDecoder(label, {fatal: true})` and fail on any difference from the source. Fixtures for broken files, tags, entities, Word rules and Frame rate correction and Subtitle offset edges MUST be written by hand.
- **QA-23** Decoding with an explicit encoding and the policy steps of SUB-2 and SUB-3 MUST be strict tests in Chrome and WebKit. The automatic choice MUST be strict on ordinary-length files; on short files an expected-results table in the repository records known misdetections, and the test MUST fail on any difference from it, including an improvement. A test MUST check that the Encoding item re-decodes a misdetected track into the right text.
- **QA-24** Video fixtures MUST be tiny synthetic files generated with ffmpeg, with the script and output committed: H.264/AAC mp4, VP9/Opus webm, HEVC, a truncated file, a non-video file named `.mp4`, and a clip of a few seconds with a visible timecode for subtitle timing.
- **QA-25** StarDict fixtures MUST come from a headword list written for the project, including the examples of DICT-10 to DICT-18 and POP-1 to POP-4, through an own generator independent of the importer that writes `.ifo`, `.idx`, `.dict`, `.syn` and `.dict.dz`, with 64-bit offsets and several `sametypesequence` values; output committed. Broken dictionaries MUST be made by editing bytes (a missing file, a truncated `.idx`, a wrong `wordcount`). A developer script MUST cross-check with pyglossary through `uv tool run` (not a dependency, not in CI) in both directions, and `.dict.dz` with `python-idzip`.
- **QA-26** The Hunspell `tests/` files MUST NOT be committed; a script MUST download them from a pinned commit, check a checksum and keep them in an ignored cache. The suite MUST compare the affix expansion with `.good` and `.wrong` for a configured list of files covering DICT-21. Small `.aff`/`.dic` files written for the project MUST cover each feature.
- **QA-27** Video fingerprint unit tests MUST check fixed expected v1 keys with a real SHA-256 `Hasher` on generated bytes: an empty file, exactly 128 KiB, 128 KiB plus 1 byte, and a large file, including one above 4 GiB through a fake `PickedFile`. The expected keys change only with a new rule version.
- **QA-28** A subtitle timing test on the timecode clip MUST check that Cues follow the video time reported by PLAY-18, and a test MUST confirm that success of opening a video is detected by metadata (OPEN-5).

Rationale: [Testing strategy for the MVP](../../.scratch/mvp/issues/20-mvp-testing-strategy.md), [Code quality tooling for the MVP](../../.scratch/mvp/issues/22-code-quality-tooling.md), [Globals allowed in core](../../.scratch/mvp/issues/23-core-allowed-globals.md), [Video fingerprint rule](../../.scratch/mvp/issues/24-video-fingerprint-rule.md), [Subtitle parsing and active Cue lookup](../../.scratch/mvp/issues/25-subtitle-parsing-cue-lookup.md), [Build, hosting and installation of the PWA](../../.scratch/mvp/issues/18-build-hosting-installation.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).

## 14. Constraints beyond the MVP

The interfaces are specified in section 3; this section lists only what the MVP MUST NOT break. Future features are not specified.

| Seam | What the MVP implements | Future requirement it serves |
|---|---|---|
| `PlayerEngine` | `<video>` engine only (ARCH-9 to ARCH-11) | An own demux, WebCodecs and WASM pipeline for MKV, MPEG-TS, AVI, AC-3, DTS and embedded text tracks |
| Subtitle parser registry | SRT parser (SUB-8 to SUB-23) | WebVTT, ASS/SSA, MicroDVD, SubViewer, TTML, SAMI and embedded text tracks |
| Translation source registry | "imported dictionary" type (ARCH-16, ARCH-17) | Translator sites opened in a browser tab, AI translation APIs, sentence translation |
| `DictionaryImporter` | StarDict importer (DICT-4, DICT-5) | Lingvo DSL and MDict dictionaries |
| `SubtitleProvider` | nothing | OpenSubtitles search and download |
| `FileAccess` | File System Access on desktop Chromium, re-pick on Android, no handles (STORE-14) | History, reopening remembered files, re-picking on iOS |
| Repositories | App settings and Video state in IndexedDB (STORE-1 to STORE-5) | History, Favorites, sync |
| `Exporter` | nothing | Export of Favorites to `.apkg`, CSV/TSV and AnkiConnect |
| `SyncAdapter` | nothing; records carry UUIDs, modification times and tombstones (STORE-5) | Sync through a third-party library |
| Command catalog and bindings | fixed default tables (UI-6, UI-8, Appendix B) | Configurable hotkeys, mouse bindings, gestures |
| `KeyNormalizer` | version 1, language-independent (DICT-10 to DICT-13) | Language rules and a closed-compound fallback |
| `Logger` | console (ERR-17) | A persistent log or error reports |
| Message catalog | English only (UI-7) | UI localization |
| "save file" seam | nothing | Saving to disk of downloaded subtitles and of exports (`.apkg`, CSV/TSV) |

- **SEAM-1** `core` MUST NOT assume that the engine is `<video>`: the subtitle layer, Cue timing and the Playback session MUST use only `PlayerEngine`, and the engine MUST keep creating its own surface (ARCH-10).
- **SEAM-2** Subtitles MUST NOT be drawn through browser text tracks.
  Why: Words of any later format and of embedded tracks stay clickable.
- **SEAM-3** The subtitle model MUST stay format-neutral: SRT-specific syntax MUST NOT leak into the model or into `core` code outside the SRT parser module, and decoding MUST stay a step separate from parsing.
- **SEAM-4** `core` MUST NOT hard-code a single Translation source or source type; the Translation pop-up MUST build its Tabs from the configured Translation sources.
- **SEAM-5** The translation request MUST keep its kind and context (ARCH-17) even though the MVP looks up Words only.
- **SEAM-6** Every dictionary format MUST be imported into the one schema of DICT-6, and one Translation source type MUST read any imported dictionary, so a new format is only a new `DictionaryImporter`.
- **SEAM-7** Form rows MUST NOT depend on their source, so a form-list import adds rows without a schema change; the lookup order MUST leave room for a closed-compound step after the hyphen split (DICT-18).
  Why: the closed-compound step needs a language on the dictionary and a new `KeyNormalizer` version.
- **SEAM-8** Video states MUST be keyed only by the Video fingerprint, never by a handle or a path, and the fingerprint rule MUST stay versioned by its key prefix (OPEN-11). The fingerprint reads MUST stay the first and last 64 KiB, from which the OpenSubtitles hash can be computed later.
- **SEAM-9** `FileAccess` MUST stay extendable with reopening a remembered file, returning the file, "permission needed" or "pick again" (after which `core` checks the Video fingerprint), without changing how files are picked.
- **SEAM-10** Records MUST keep UUIDs, modification times, tombstones and change cursors (STORE-5), and records MUST NOT be hard-deleted.
- **SEAM-11** Panel buttons and keys MUST invoke commands only by id through binding tables (UI-5, UI-6).
- **SEAM-12** `core` MUST NOT return human-readable text, and UI strings MUST NOT be written in markup (ARCH-8, UI-7).
- **SEAM-13** Any network request added later MUST go through a seam and fail with a typed code without breaking offline use (BUILD-7).
- **SEAM-14** Saving to disk MUST go through one shared "save file" seam.

Known constraints for later features:

- An MDict source needs a parser of Quinoa's own: `js-mdict` is AGPL-3.0 from v7 and Node-only, and `mdict-js` has no license.
- iOS Safari support needs a device check that `muted` works for the mute button, since `HTMLMediaElement.volume` is fixed at 1 there.
- A WASM or JS pipeline is the only way to AC-3, E-AC-3 and DTS audio, embedded subtitle tracks and audio-track switching; browsers do not provide them.
- Translator sites forbid framing and cannot be shown inside the app; they open in a browser tab. Apple Dictionary and DeepL are dropped; Lingvo is DSL only.
- How a dictionary that needs importing again (DICT-13) is shown is decided together with `KeyNormalizer` version 2; the MVP has only the version check of DICT-13.

Rationale: [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Can a PWA meet Quinoa's requirements on Linux and Android?](../../.scratch/mvp/issues/01-pwa-feasibility.md), [Stack choice: PWA or Kotlin Multiplatform](../../.scratch/mvp/issues/08-stack-choice.md), [Irregular forms and compounds in the MVP](../../.scratch/mvp/issues/21-irregular-forms-compounds.md), [Video fingerprint rule](../../.scratch/mvp/issues/24-video-fingerprint-rule.md), [Shape and contents of the MVP specification](../../.scratch/mvp/issues/19-mvp-spec-shape.md), [ADR 0001](../adr/0001-pwa-stack.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).

## 15. Out of scope

- OpenSubtitles search and download, including logged-in downloads through CORS.
- Lingvo DSL and MDict sources, translator sites opened in a browser tab, AI translation APIs.
- The sentence button and sentence detection, decided with the first sentence translation source.
- Favorites and export to Anki, sync, playlists and the playback queue, history, and file access permissions kept across sessions on Chrome Android.
- Configurable hotkeys, mouse bindings and gestures, UI localization.
- Subtitle formats other than SRT; video formats the browser does not play natively.
- Platforms other than Linux and Android.
- Opening files from the OS file manager (manifest `file_handlers`).
- Import of irregular-form lists and a lookup fallback for closed compounds.
- Dictionary resources (sounds, pictures) and segmentation of languages written without spaces.

Rationale: [Map: Quinoa MVP specification](../../.scratch/mvp/map.md), [Download from OpenSubtitles with a JWT in the browser](../../.scratch/mvp/issues/10-opensubtitles-download-cors.md), [File access permissions of an installed PWA on Chrome Android](../../.scratch/mvp/issues/11-chrome-android-fsa-persistence.md).

## Appendix A: error code catalog

Each code has a quoted label that names it in this specification and a stable id (ERR-18). "Notice" names the Notice level; "Inline" names the surface of ERR-4.

| Code | Id | Level | Notice | Inline | Actions | Rule |
|---|---|---|---|---|---|---|
| "no single video picked" | `open.no-single-video` | error | yes | none | none | OPEN-2 |
| "picked files ignored" (names) | `open.files-ignored` | warning | yes | none | none | OPEN-4, DICT-26, DICT-30 |
| "video cannot be opened" (file, reason) | `open.video-cannot-open` | error | yes | video area, with no session open | Open file | OPEN-7 |
| "video state unavailable" | `open.state-unavailable` | warning | yes, hides after 6 s | none | none | OPEN-12, ERR-20 |
| "playback failed" | `play.failed` | error | no | video area | Retry, Open file | PLAY-19 |
| "SRT file not readable" | `sub.file-not-readable` | error | yes | none | none | SUB-12 |
| "subtitle format not recognized" | `sub.format-not-recognized` | error | yes | none | none | SUB-12 |
| "subtitles too large" | `sub.too-large` | error | yes | none | none | SUB-10, SUB-12 |
| "unparsable subtitles" | `sub.unparsable` | error | yes, except STORE-8 | track's row | Change encoding, Unload | SUB-14, ERR-10 |
| "wrong encoding suspected" | `sub.wrong-encoding` | warning | yes, except STORE-8 | track's row | Change encoding | SUB-7, ERR-11 |
| "subtitles partly skipped" (count, first line) | `sub.partly-skipped` | warning | yes, except STORE-8 | track's row | Change encoding | SUB-18, ERR-11 |
| "not enough space" (needed and free MB) | `dict.not-enough-space` | error | yes | none | none | DICT-9, DICT-28, ERR-20 |
| "dictionary import failed" (reason) | `dict.import-failed` | error | yes | dictionary row "Import failed: <reason>" | Pick files again, Dismiss | DICT-8, DICT-26, DICT-27 |
| "hunspell data unusable" (dictionary, reason) | `dict.hunspell-unusable` | warning | yes | dictionary row note "Imported without word forms" | none | DICT-24, DICT-29, ERR-20 |
| "dictionary could not be read" | `dict.not-readable` | error | no | Tab | Retry | POP-13, DICT-20 |
| "dictionary damaged" | `dict.damaged` | error | no | dictionary row "Damaged, import again" | none | DICT-20 |
| "dictionaries unavailable" | `dict.unavailable` | error | no | dictionary settings, Translation pop-up | none | STORE-19 |
| "storage not persisted" | `store.not-persisted` | warning | only when the request before an import is denied | dictionary settings | Install (when available) | STORE-18 |
| "settings not saved" | `store.settings-not-saved` | error | yes, once | none | none | STORE-16 |
| "state not saved" ("storage full" for QuotaExceeded) | `store.state-not-saved` | error | once per series | none | none | STORE-15, ERR-9 |
| "new version available" | `build.new-version` | warning, no auto-hide | yes | none | Reload | BUILD-12, ERR-20 |
| "close other windows" | `build.close-other-windows` | warning, no auto-hide | yes, hides itself once `opened` is reported | none | none | BUILD-16, ERR-20 |
| "unexpected error" | `app.unexpected-error` | error | once per series | none | Reload | ERR-14 |

Rationale: [Error messages in the MVP](../../.scratch/mvp/issues/17-mvp-error-messages.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).

## Appendix B: command catalog and key bindings

Each command has a name that describes it, an id with arguments (UI-10) and, where used, a desktop key. Arguments in braces are fixed by the binding tables (UI-6), except those that name a value given by the control (the slider, a menu choice, the row of a dictionary or a Tab). Desktop keys are the fixed defaults of PLAY-15; "Panel" means a control panel or menu control in both UIs unless stated.

| Command | Id and arguments | Desktop key | Panel or menu |
|---|---|---|---|
| Play/pause | `play.toggle` | Space | Play/pause button |
| Stop | `play.stop` | S | Stop button |
| Seek -5 s | `play.seek-step` `{ms: -5000}` | Ctrl+Left | Seek -5 s button |
| Seek +5 s | `play.seek-step` `{ms: 5000}` | Ctrl+Right | Seek +5 s button |
| Seek to position | `play.seek-to` `{ms}` from the slider | none | Time slider |
| Previous Cue | `cue.previous` | Left | Previous Cue button |
| Next Cue | `cue.next` | Right | Next Cue button |
| Start of the current Cue | `cue.start-of-current` | Backspace | Start of the current Cue button |
| Volume up | `play.volume-step` `{delta: 0.05}` | Up | Volume control (desktop UI only) |
| Volume down | `play.volume-step` `{delta: -0.05}` | Down | Volume control (desktop UI only) |
| Set volume | `play.set-volume` `{volume}` from the control | none | Volume control (desktop UI only) |
| Mute | `play.toggle-mute` | M | Mute button |
| Fullscreen | `play.toggle-fullscreen` | F | Fullscreen button |
| Close pop-up, otherwise close the open panel, otherwise leave fullscreen (PLAY-16) | `app.escape` | Esc | none |
| Close the Translation pop-up | `pop.close` | none | Close button, click outside (desktop UI); tap outside, swipe down, system Back (mobile UI) |
| Show/hide Track 1 | `sub.toggle-visible` `{track: 1}` | 1 | Subtitles menu |
| Show/hide Track 2 | `sub.toggle-visible` `{track: 2}` | 2 | Subtitles menu |
| Speed down | `play.speed-step` `{steps: -1}` | `[` | Speed menu |
| Speed up | `play.speed-step` `{steps: 1}` | `]` | Speed menu |
| Set speed | `play.set-speed` `{speed}` from the menu | none | Speed menu |
| Track 1 offset -100 ms | `sub.offset-step` `{track: 1, ms: -100}` | Z | Subtitles menu |
| Track 1 offset +100 ms | `sub.offset-step` `{track: 1, ms: 100}` | X | Subtitles menu |
| Track 2 offset -100 ms | `sub.offset-step` `{track: 2, ms: -100}` | Shift+Z | Subtitles menu |
| Track 2 offset +100 ms | `sub.offset-step` `{track: 2, ms: 100}` | Shift+X | Subtitles menu |
| Reset Track 1 or Track 2 offset | `sub.offset-reset` `{track}` | none | Subtitles menu |
| Set source or target frame rate of a track | `sub.set-frame-rate` `{track, side, fps}` with `side` `source` or `target` | none | Subtitles menu |
| Set Subtitle encoding of a track | `sub.set-encoding` `{track, encoding}` | none | Subtitles menu |
| Change encoding (open the Encoding item of a track) | `sub.open-encoding` `{track}` | none | Notice and inline actions |
| Set font size of a track | `sub.set-font-size` `{track, percent}` | none | Subtitles menu |
| Pick a file for a track | `sub.pick-file` `{track}` | none | Subtitles menu |
| Unload a track | `sub.unload` `{track}` | none | Subtitles menu, inline action |
| Open file | `app.open-file` | none | Open button, "Open file" button in the empty video area, app menu item Open file (UI-9), Notice and inline actions |
| Retry playback | `play.retry` | none | Inline action |
| Retry lookup | `pop.retry-lookup` `{dictionary}` | none | Tab action |
| Pick dictionary files again | `dict.pick-again` `{dictionary}` | none | Dictionary row action |
| Dismiss failed import | `dict.dismiss-failed` `{dictionary}` | none | Dictionary row action |
| Open the dictionary settings | `dict.open-settings` | none | Translation pop-up buttons "Connect a dictionary" and "Dictionary settings", app menu item Dictionaries |
| Remove a dictionary | `dict.remove` `{dictionary}` | none | Dictionary row action "Confirm remove" (DICT-32) |
| Enable or disable a dictionary | `dict.set-enabled` `{dictionary, enabled}` | none | Dictionary row control (DICT-25) |
| Move a dictionary's Tab | `dict.move` `{dictionary, place}` | none | Dictionary row control (DICT-25) |
| Open the app menu | `app.open-menu` | none | App menu button in the control panel and in a corner of the empty video area (UI-9) |
| Open the settings | `app.open-settings` | none | App menu item Settings |
| Open About | `app.open-about` | none | App menu item About |
| Set the UI choice | `app.set-ui` `{ui}` with `ui` `auto`, `desktop` or `mobile` | none | Settings (UI-3) |
| Close the dictionary settings or Settings | `app.close-panel` | none (Esc through `app.escape`) | Close button; system Back (mobile UI) |
| Install | `app.install` | none | App menu, "storage not persisted" warning |
| Reload | `app.reload` | none | Notice action |

The mobile UI has no keys; volume is left to the device's hardware keys.

Rationale: [Player feature scope of the MVP](../../.scratch/mvp/issues/06-mvp-player-scope.md), [Semantics of subtitle fps and offset for SRT](../../.scratch/mvp/issues/07-subtitle-fps-offset.md), [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Clickable subtitle behavior in the MVP](../../.scratch/mvp/issues/05-clickable-subtitles-behavior.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).
