# Quinoa MVP specification

Status: draft for review
Last changed: 2027-01-01

Sections 7 to 11 are in [mvp-part-2.md](mvp-part-2.md); sections 12 to 15 and Appendices A and B are in [mvp-part-3.md](mvp-part-3.md). The three files (this one, mvp-part-2.md and mvp-part-3.md) are one specification.

## 1. Purpose and scope

This document specifies the minimum viable product (MVP) of Quinoa, a video player for learning foreign languages. It is the single source of truth for implementing the MVP. It is written for the agents that slice it into implementation work and implement it, with a human as reviewer.

The MVP:

- plays a local video file picked through the system file dialog: natively where the browser can, and converted while it is watched where it cannot ([ADR 0005](../adr/0005-old-formats-converted-while-playing.md));
- shows up to two SRT Subtitle tracks at once, Track 1 at the bottom and Track 2 at the top, each with its own Subtitle encoding, Frame rate correction, Subtitle offset, font size and visibility;
- has the standard playback controls, fullscreen, playback speed from 0.5 to 2.0 and Cue navigation, with fixed keys in the desktop UI and panel buttons in both UIs;
- makes every Word of a shown Cue clickable and shows its translation in a Translation pop-up with one Tab per enabled StarDict dictionary, imported once into the app's own SQLite representation;
- remembers App settings, the Dictionary list and one Video state per Video fingerprint;
- reports errors and warnings at the object they belong to and as Notices;
- is a PWA served from one origin on its own domain, installable and fully usable offline after the first visit, old video formats once the Decoder is downloaded (BUILD-7).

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

- **ARCH-1** Quinoa MUST be a PWA written in TypeScript, built with Vite, with Svelte UIs, playing video through the `<video>` element, which gets a file that the browser cannot play converted, through Media Source Extensions ([ADR 0005](../adr/0005-old-formats-converted-while-playing.md)). It MUST NOT embed a webview.
- **ARCH-2** The MVP MUST work in Chromium (Chrome, Edge) on Linux desktop and on Android. Firefox and desktop Safari are not supported.
- **ARCH-3** The app MUST be one Vite app, not a monorepo, with the layers `core`, `platform`, `ui/shared`, `ui/desktop` and `ui/mobile`, and a composition root that lives outside the UI directories.

### Layers

- **ARCH-4** `core` MUST be plain TypeScript: the subtitle model, timing, Cue navigation, Word splitting, lookup policy, the code catalog, the command catalog and the interfaces of every seam. It MUST NOT import Svelte, any other layer, or use a DOM or Web API except as allowed by ARCH-21.
- **ARCH-5** `platform` MUST implement the `core` interfaces on Web APIs (`<video>`, IndexedDB, OPFS and SQLite, File System Access, `<input type=file>`, `TextDecoder`, `crypto`, the console). It MUST NOT import any UI layer.
- **ARCH-6** Dependencies MUST point towards `core`. The UI layers MUST NOT import `platform`. The composition root MUST be the only place that wires `platform` implementations into `core`.
- **ARCH-7** `core` MUST expose observable values through the Svelte store contract (an object with `subscribe`), implemented in `core` without importing Svelte. The UI MUST read them as stores and MUST change state only by calling `core` commands. The one exception is closing a Notice (ERR-6).
- **ARCH-8** `core` MUST NOT return human-readable text. Errors, warnings and on-screen feedback (such as the offset message of SUB-37) MUST be typed codes with parameters that the UI turns into text (UI-7).

### Seams specified for the MVP

- **ARCH-9** `PlayerEngine` (in `core`) MUST open a source, play, pause, seek, set speed, volume and mute; report time, duration, paused, ended, errors and the size of the picture; list embedded text tracks; list the Audio tracks of the open video, each with whether it can be played, tell which one is heard and switch to another; and say whether it can play a file. The `<video>` implementation MUST always return an empty list of embedded text tracks. It MUST list the Audio tracks of MKV, WebM, MP4, M4V and MOV files, and an empty list for any other format and for a header it cannot understand. A switch MUST keep the position, speed, volume, mute and whether the video plays, and MUST NOT change the file on the disk ([ADR 0004](../adr/0004-audio-track-by-changed-header.md)); when it fails, the Audio track heard before MUST come back in the same state. Conversion (ARCH-11) MUST return an empty list of embedded text tracks too, MUST list every Audio track of the file and MUST count at most the one that is heard as one that can be played; the size of the picture it reports is that of the shape the file asks for (PLAY-29). Opening MUST also be able to fail because the file needs the Decoder, which is not there (OPEN-19).
- **ARCH-10** The UI MUST hand the engine a container element, and the engine MUST create its own surface in it (`<video>` in the MVP). Subtitles MUST be drawn by Quinoa's own layer over that surface and MUST NOT use browser text tracks. Cue timing MUST read time only from the engine.
- **ARCH-11** The composition root MUST create one `PlayerEngine` per file. `platform` MUST choose behind it between the `<video>` engine and Conversion (OPEN-18), as the choice can need a try. `core` MUST hand the engine only a `PickedFile` (ARCH-18); `platform` takes the underlying `File` from its own `PickedFile` wrapper.
- **ARCH-12** The subtitle model in `core` MUST be format-neutral and immutable: a list of Cues with integer-millisecond start and end times, whose text is a sequence of styled runs with italic, bold, underline and colour. Properties for font and position MUST be addable later as further run properties that a run can lack, without changing existing ones.
- **ARCH-13** A subtitle parser registry in `core` MUST hold one module per format that recognizes its files by name or content and turns decoded text into the subtitle model. The MVP registers SRT only (SUB-9). Decoding bytes into text MUST be a separate step before the parser (SUB-1).
- **ARCH-14** Frame rate correction and Subtitle offset MUST be a per-track time mapping over the model, never a change of the model. A Subtitle track's style (font size in the MVP) MUST belong to the Subtitle track, not to its Cues.
- **ARCH-15** `TextDecoding` MUST decode bytes by an encoding label, strictly or not; `CharsetDetector` MUST turn bytes into ranked encoding labels. `platform` implements them on `TextDecoder` and the `chardet` package.
- **ARCH-16** `core` MUST keep a registry of Translation source types; the MVP registers only the "imported dictionary" type, and every enabled imported dictionary is its own Translation source. Each Translation source MUST declare what it translates (Words, sentences) and how its result is shown (inside its Tab, or as a button that opens a URL in a new browser tab).
- **ARCH-17** A translation request MUST carry the text, its kind (Word or sentence) and its context (the text of the Cue the Word came from). A lookup MUST be asynchronous and cancellable through an `AbortSignal`. A result MUST be one of: "not found", an error code, or a list of articles, each with its Headword, content type and body.
- **ARCH-18** `FileAccess` MUST let the user pick several files at once and return each as a `PickedFile` with `name`, `size` and `read(offset, length)` returning `Promise<Uint8Array>`. Video, SRT, dictionary and Hunspell files MUST be read through `read()`, except that `<video>` and Conversion read the video's `File` themselves (ARCH-11). The implementations are fixed in STORE-14.
- **ARCH-19** The time, randomness, hashing, storage quota and logging seams MUST be:
  - `Clock` with `now()` (milliseconds of Unix time) and `after(ms, callback)`, which returns a cancel function; `platform` implements it on `Date.now` and `setTimeout`/`clearTimeout`;
  - `IdGenerator` with `newId()` returning a UUID v4 string; `platform` implements it on `crypto.randomUUID()`;
  - `Hasher` with `digest(bytes)` returning `Promise<Uint8Array>` (SHA-256); `platform` implements it on `crypto.subtle.digest`;
  - `StorageQuota` with `estimate()` returning the origin's usage and quota in bytes and `persist()` returning whether storage is persisted; `platform` implements it on `navigator.storage.estimate()` and `navigator.storage.persist()`; when to call them is policy in `core` (DICT-9, STORE-17);
  - `Logger` taking a code, a level, parameters and a cause; `platform` implements it on the console (ERR-17).
- **ARCH-25** `core` MUST reach the other Browser tabs through one seam of its own, which sends a message to every other open tab, gives the messages of the others and tells when a tab has closed; `platform` implements the messages on `BroadcastChannel`.
- **ARCH-26** `core` MUST reach the Decoder through one seam of its own, `ConversionDecoder`, which tells how the device stands with it (checking, unavailable, absent, downloading, present), downloads it and removes it; `platform` implements it on the Cache API (BUILD-25).

### Allowed globals in `core`

- **ARCH-20** The `core` TypeScript project MUST use `lib: ["es2023"]` and `types: []`. `URL`, `structuredClone`, `queueMicrotask`, `EventTarget`, `performance`, `console`, `TextDecoder` and timers MUST NOT be available to `core`.
- **ARCH-21** A hand-written `globals.d.ts` in `core`, included only by the `core` project and never by the app project, MUST declare exactly `AbortController` (constructor, `signal`, `abort(reason?)`) and the instance members of `AbortSignal` (`aborted`, `reason`, `throwIfAborted()`, and `addEventListener`/`removeEventListener` for `"abort"` only), as a subset of lib.dom with no static members.
  Why: `AbortSignal.timeout` would bypass `Clock`, and the declarations are a subset of lib.dom, so the app project must not include the file or its declarations would conflict.
- **ARCH-22** ESLint MUST forbid `Date.now()`, `new Date()` without arguments and `Math.random()` in `core` files. `new Date(ms)` for formatting a known time stays allowed.
- **ARCH-23** `core` MUST cancel with `abort(reason)` and its own cancellation value and MUST recognize a cancelled operation by `signal.aborted`, never by inspecting a `DOMException`. When the signal fires, every cancellable `platform` implementation MUST reject with `signal.reason` and leave nothing behind. A cancellation MUST NOT be logged as an error.

### Workers

- **ARCH-24** Dictionary import and lookup MUST run in one dedicated dictionary Worker behind a `core` interface (DICT-1). Conversion MUST run in Workers of its own. Subtitle decoding, parsing and the Video fingerprint MUST run on the main thread (SUB-8, OPEN-9).

Rationale: [Stack choice: PWA or Kotlin Multiplatform](../../.scratch/mvp/issues/08-stack-choice.md), [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Globals allowed in core](../../.scratch/mvp/issues/23-core-allowed-globals.md), [Code quality tooling for the MVP](../../.scratch/mvp/issues/22-code-quality-tooling.md), [Subtitle text encodings in the MVP](../../.scratch/mvp/issues/15-subtitle-text-encodings.md), [Subtitle parsing and active Cue lookup](../../.scratch/mvp/issues/25-subtitle-parsing-cue-lookup.md), [Dictionary lists that stay in step between tabs](../../.scratch/mvp-impl/issues/17-dictionary-lists-in-step-between-tabs.md), [ADR 0001](../adr/0001-pwa-stack.md), [ADR 0003](../adr/0003-dictionary-list-merged-between-tabs.md), [ADR 0005](../adr/0005-old-formats-converted-while-playing.md); the Kotlin Multiplatform alternative that was not chosen: [Video playback options for Kotlin Multiplatform](../../.scratch/mvp/issues/02-kmp-video-playback.md), [Webview options for Kotlin Multiplatform](../../.scratch/mvp/issues/03-kmp-webview.md), [Can a PWA meet Quinoa's requirements on Linux and Android?](../../.scratch/mvp/issues/01-pwa-feasibility.md).

## 4. Opening a video

### The Open dialog

- **OPEN-1** The Open command MUST show one system file dialog that accepts several files at once (STORE-14).
- **OPEN-2** When the picked files contain no video or more than one video, the app MUST NOT open any of them, the current Playback session MUST stay as it is, and an error Notice "no single video picked" MUST be shown (Appendix A).
- **OPEN-3** When the picked files contain exactly one video, that video MUST open, and an SRT file among them whose base name equals the video's base name MUST become Track 1 (STORE-9 applies when the video has a Video state). An SRT file here MUST be a file whose name ends in `.srt` in any case; the content of the other picked files is not looked at.
- **OPEN-4** Every other picked file (other SRT files, unknown files) MUST be ignored, with one warning Notice "picked files ignored" listing their names. Track 2 MUST be loadable only through the Subtitles menu (PLAY-14).
- **OPEN-14** A picked file MUST be a video exactly when its name ends, in any case, with a dot and one of the extensions `mp4`, `m4v`, `mov`, `webm`, `mkv`, `ogv`, `avi`, `wmv`, `flv`, `ts`, `m2ts`, `mts`, `mpg`, `mpeg`, `3gp`, `vob`, `asf`, `divx` and `m2t`. The list MUST be a `core` constant. A listed file that neither the browser nor Conversion can play is handled by OPEN-7 or OPEN-19.
  Why: `PickedFile` has no MIME type, so a file is classified by its name only.
- **OPEN-15** The base-name comparison of OPEN-3 MUST ignore case. When several SRT files match, the one equal in case MUST win, otherwise the first by name in code-point order; the other matching files fall under OPEN-4.

### Opening

- **OPEN-5** Opening MUST succeed only when the engine has reported the video's metadata; an answer of `canPlayType` alone MUST NOT count as success.
- **OPEN-6** The current Playback session MUST close only after the new video has loaded (OPEN-5). Only one Playback session is open at a time.
- **OPEN-7** When the new video cannot be opened (a format that neither the browser nor Conversion can play, file not readable), the current Playback session MUST stay open, the SRT files picked with the video MUST be dropped, a Video state MUST NOT be created, and an error Notice "video cannot be opened" naming the file and the reason MUST be shown with an "Open file" action. With no Playback session open, the empty video area MUST show the same text inline with the same action.
- **OPEN-16** A video opened without a Video state MUST open paused at 0, as STORE-6 states for a video with a Video state.
- **OPEN-17** A video that has no picture that the browser or Conversion can decode (for example HEVC with AAC sound on a device without an HEVC decoder, of which only the sound would play) MUST be handled by OPEN-7 as a format that is not supported.
- **OPEN-18** Which way a video is played MUST be told from its content, never from its name or MIME type: Conversion MUST be used only when the browser cannot play the picture or the sound to be heard, and the browser is asked, not a list. Conversion MUST read AVI, MPEG-PS (VOB, MPG), MPEG-TS, FLV and ASF beside MKV, MP4, 3GP and Ogg, and decode the pictures MPEG-1, MPEG-2, MPEG-4 Part 2 with its Microsoft variants, H.263, Sorenson H.263, Theora, WMV 1 and 2 and Motion JPEG and the sound AC-3, E-AC-3, DTS, TrueHD, MLP, MP2, MP3, WMA, PCM (that of DVD and Blu-ray too), ADPCM and AAC (in LATM too). A device that lacks something that Conversion needs MUST still start Quinoa and refuse only a file that needs what is missing; without an encoder for the sound, the picture plays without it.
- **OPEN-19** A file that only Conversion might play, opened while the Decoder is absent or downloading, MUST be handled by OPEN-7 with the error "video needs the decoder" (Appendix A) in the place of "video cannot be opened", with "Download" and "Open file". That "Download" MUST download the Decoder and then open the same pick, its SRT file included; after a failed download the next successful one MUST do so, and a new pick gives this up. A download that the user did not ask for there MUST only take back what was said (ERR-6). A device that cannot convert MUST refuse such a file by OPEN-7.

### Video fingerprint

- **OPEN-8** `core` MUST compute the Video fingerprint by rule v1:
  - a file of at most 131,072 bytes (128 KiB), including an empty file: SHA-256 of the whole file, read once;
  - a larger file: SHA-256 of the first 65,536 bytes followed by the last 65,536 bytes, with no byte entering the hash twice;
  - the key is the string `v1:<size in bytes, decimal>:<SHA-256 as 64 lowercase hex characters>`; the size is not mixed into the hash and the hash is not truncated.
- **OPEN-9** The bytes MUST be read through `PickedFile.read()` and hashed through `Hasher.digest()` (ARCH-19), on the main thread, with no timeout, in parallel with opening the file in the `PlayerEngine`. Sizes and offsets MUST keep full precision for files above 4 GiB.
- **OPEN-10** The Playback session MUST accept commands (play, seek, loading tracks) only once the fingerprint is computed and the Video state is found and applied, or found missing.
  Why: an early play or seek would overwrite the remembered position.
- **OPEN-11** The rule version MUST be the key prefix. When a later rule version exists, `core` MUST compute the current key on opening and, on a miss, the keys of older versions; a Video state found under an older key MUST be moved to the current key. The MVP has only v1.
- **OPEN-12** When `PickedFile.read()` or `Hasher.digest()` rejects, or the stored Video state cannot be read, the video MUST still open from 0, a Video state MUST NOT be loaded or written in that Playback session, and a warning "video state unavailable" MUST be reported. An engine error is handled by PLAY-19, not by this rule.
  Why: a write in such a session would overwrite a Video state that only could not be read.
- **OPEN-13** Two different files with the same size and the same first and last 64 KiB share one Video state, and the same video with other bytes gets a new key; the MVP MUST NOT add protection against either.

Rationale: [Video fingerprint rule](../../.scratch/mvp/issues/24-video-fingerprint-rule.md), [Stack choice: PWA or Kotlin Multiplatform](../../.scratch/mvp/issues/08-stack-choice.md), [Error messages in the MVP](../../.scratch/mvp/issues/17-mvp-error-messages.md), [Globals allowed in core](../../.scratch/mvp/issues/23-core-allowed-globals.md), [MVP persistence model](../../.scratch/mvp/issues/16-mvp-persistence-model.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md), [ADR 0005](../adr/0005-old-formats-converted-while-playing.md).

## 5. Player

### Controls

- **PLAY-1** The player MUST have a time slider showing the current time and the duration, play/pause, Stop, seek 5 s back and forward, volume with mute (PLAY-8), show/hide per Subtitle track, fullscreen, a Speed menu, a Subtitles menu and, for a video with two or more Audio tracks, an Audio menu. The Audio menu MUST list all of them with language, name, codec and channels and mark the one that is heard; one that cannot be played MUST be listed as not supported and MUST NOT be chosen.
- **PLAY-2** Stop MUST pause and return to the start; the video and its Subtitle tracks MUST stay open.
- **PLAY-3** Seek back and forward MUST move the position by 5 s.
- **PLAY-4** Playback speed MUST be one of the seven values 0.5, 0.75, 1.0, 1.25, 1.5, 1.75 and 2.0, chosen in the Speed menu or stepped with keys (Appendix B), with pitch preserved.
- **PLAY-20** A video without a Video state MUST open at speed 1.0; the speed is not carried over from other videos.
- **PLAY-21** Until the App settings hold a volume, the volume MUST be 1.0 and mute MUST be off.
- **PLAY-22** Speed down at 0.5 and speed up at 2.0 MUST do nothing; the speed MUST NOT wrap around.
- **PLAY-23** The volume keys MUST step the volume by 0.05, clamped to 0..1, with the result rounded to the step. Volume up while muted MUST unmute.
- **PLAY-26** Setting the volume with the volume control (`play.set-volume`) MUST unmute. The volume and mute MUST stay as they are when another video is opened.
- **PLAY-5** Fullscreen MUST be available in both UIs through the Fullscreen API when the browser provides it; otherwise the fullscreen control and the F key do nothing visible (ERR-19). Subtitle tracks, the Translation pop-up and Notices MUST stay usable in fullscreen.
- **PLAY-6** On Android, orientation MUST follow the device and the system rotation lock; entering or leaving fullscreen MUST NOT change it.
- **PLAY-29** A converted video MUST play like any other, with its subtitles, seeking, every speed with the pitch kept and its remembered position. It MUST start without waiting for the whole file, which is read piece by piece; only a limited stretch ahead of the position is converted, and nothing of it is written to the disk. A seek MUST show the asked position, not the nearest keyframe. A stream that the browser can decode MUST only be repackaged. An interlaced picture that Quinoa decodes MUST have no stripes; one that is only repackaged looks as the browser shows it. The picture MUST have the shape the file asks for, also with pixels that are not square, and converted multichannel sound MUST be mixed down to stereo.
- **PLAY-30** A video of which no Audio track can be played without the Decoder, while it is absent or downloading, MUST open and play without sound, with the warning "sound needs the decoder" and its "Download", which does not hide by itself and goes once the Decoder is there or another video opens (ERR-6). Once the Decoder is there, the same file MUST be opened again and go on at the same position with sound, with its speed, volume, mute and subtitles, playing or paused as before; when it cannot be reopened, the video MUST go on as it was, and the failure is only logged. A video that has failed is left to Retry (PLAY-19).

### Cue navigation

- **PLAY-7** Cue navigation MUST follow Track 1, or Track 2 when Track 1 is not loaded or hidden, and MUST work on mapped times (SUB-24, SUB-25). With a reference Cue defined as the Active Cue with the latest start (the last Active Cue in model order) or, when no Cue is active, the last Cue that ended (largest mapped end at or before the current time, ties to the later in model order):
  - "start of the current Cue" MUST seek to the reference Cue, and MUST do nothing when there is none;
  - "previous Cue" MUST seek to the last Cue before the reference Cue in model order whose mapped start is more than 1 ms before the mapped start of the reference Cue, and MUST do nothing when there is none;
  - "next Cue" MUST seek to the first Cue whose mapped start is after the current time, and MUST do nothing when there is none or when that start is at or past the end of the video (SUB-38);
  - Cues whose mapped end is at or before 0 MUST be skipped;
  - every seek MUST target the target Cue's mapped start plus 1 ms, or the middle of the Cue when its mapped length is less than 2 ms.
  Why: a floating-point round trip through `currentTime` in seconds otherwise lands before the Cue, and "previous Cue" would otherwise return to the same place for ever among Cues that start together; a Cue that short would otherwise be over at the time sought.

### Volume

- **PLAY-8** The desktop UI MUST have a volume control and a mute control. The mobile UI MUST have only a mute button; volume is left to the device's hardware keys.

### Control panel

- **PLAY-9** The control panel MUST have buttons for previous Cue, start of the current Cue, next Cue, and seek -5 s and +5 s, in both UIs.
- **PLAY-10** During playback the control panel MUST hide after 3 s without input. It MUST be shown again by moving the mouse in the desktop UI and by a tap on the video outside Words in the mobile UI. It MUST NOT hide while paused, while the Translation pop-up is open or while a field for typing a value (PLAY-13) is open; the 3 s start again when the field closes.
- **PLAY-11** While the control panel is visible, Track 1 MUST move above it, so the panel never covers clickable Words.
- **PLAY-12** The Speed menu MUST list the seven values of PLAY-4.
- **PLAY-13** The Subtitles menu MUST have, for each of Track 1 and Track 2: pick a file (replaces the current one), unload, show/hide, font size, the source and target frame rate lists, the Subtitle offset with -, + and reset buttons, and the Encoding item (SUB-5). Each item MUST work the same in both UIs.
  - The value between - and + of the Subtitle offset and of the font size MUST look like plain text and MUST turn into a text field on a click, a tap or Enter. The field MUST hold the shown value without its unit, all of it selected.
  - Enter and leaving the field (a click or tap elsewhere, Tab, closing the menu) MUST apply the typed text; -, + and reset MUST apply it first and then act. Nothing is applied while the user types, and text that was not changed is not applied. Switching to another window is not leaving. After Enter or Esc the focus MUST be on the value.
  - Text that is not a value (SUB-31, SUB-40) MUST change nothing: on Enter the field stays open and is marked as wrong, also for assistive technology; on leaving, the previous value comes back.
  - In the mobile UI the field MUST ask for a numeric keyboard with a decimal separator, and an open field of the Subtitle offset MUST have two buttons beside it that do not count as leaving it: ± switches the sign, : puts a colon in at the cursor. The desktop UI MUST NOT have them.
    Why: the numeric keyboard of a phone may have neither key.
- **PLAY-14** Loading a file into a track through the Subtitles menu MUST follow SUB-9 to SUB-14.

### Input

- **PLAY-15** The desktop UI MUST bind the fixed keys of Appendix B; the key table MUST NOT be editable in the MVP. While a field for typing a value (PLAY-13) is open, every key MUST go to it and the bound keys MUST NOT act, except Space, which stays play/pause and types nothing.
- **PLAY-16** Esc MUST close the Translation pop-up when it is open, otherwise close the open panel (the dictionary settings, Settings, About or the app menu), and otherwise leave fullscreen. Esc MUST NOT close Notices.
- **PLAY-25** While the Speed menu or the Audio menu is open, Up and Down MUST move between its items, Enter MUST choose the item and Esc MUST close only the menu. Space MUST stay play/pause.
- **PLAY-27** In the Subtitles menu the file dialog of a track MUST take one file, and a track that is not loaded MUST have only the item to pick a file. The font size MUST be changed with - and + buttons, one step each, or typed (PLAY-13). While a field for typing a value is open, Up and Down MUST change its number by one step of the setting, do nothing with text that is not a value, and apply nothing yet; Esc MUST close only the field and discard the text. In the desktop UI the menu MUST go together with the control panel; while its Encoding list or a frame rate list is open, Up and Down MUST move between the items of the list, Enter MUST choose one and Esc MUST close only the list; otherwise Esc MUST close only the menu. Space MUST stay play/pause.
- **PLAY-17** The mobile UI MUST have no gestures on the video; a tap on a Word is a click (POP-9).
- **PLAY-28** In the mobile UI the Speed menu, the Audio menu and the Subtitles menu MUST go together with the control panel, and MUST NOT come back with it. Every touch counts as input for PLAY-10, also one that scrolls a menu, and the 3 s MUST NOT run while a finger is on the screen or while a field for typing a value (PLAY-13) is open. A tap on the video outside Words MUST only show the panel, never hide it.

### Engine errors

- **PLAY-18** Time updates of the `<video>` engine MUST be reported on every animation frame during playback, by reading `currentTime`, and on `seeked`, `pause`, `play`, `ratechange`, `ended` and `timeupdate`; the frame loop MUST stop while paused.
  Why: `timeupdate` alone comes about every 250 ms, which is too coarse for subtitle timing. A hidden tab gets no animation frames, so without `timeupdate` the position written there (STORE-11) would be old.
- **PLAY-19** When the engine reports an error during playback (decode error, file no longer readable, a Conversion that fails), the video MUST pause, the Playback session MUST stay open with its position kept, and the video area MUST show an inline error "playback failed" with "Retry" (reopen the same file at the current position) and "Open file". Subtitle tracks and menus MUST keep working. The error MUST go away after a successful Retry or when another video is opened.
- **PLAY-24** After a successful Retry the video MUST be paused, with the position, speed, volume and mute it had. While the error is shown, seeking and Stop MUST change the position that Retry reopens at, and play/pause MUST do nothing. A Retry that cannot reopen the file MUST leave the error shown.

Rationale: [Player feature scope of the MVP](../../.scratch/mvp/issues/06-mvp-player-scope.md), [Subtitle parsing and active Cue lookup](../../.scratch/mvp/issues/25-subtitle-parsing-cue-lookup.md), [Error messages in the MVP](../../.scratch/mvp/issues/17-mvp-error-messages.md), [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Build, hosting and installation of the PWA](../../.scratch/mvp/issues/18-build-hosting-installation.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md), [ADR 0005](../adr/0005-old-formats-converted-while-playing.md).

## 6. Subtitle tracks

### Decoding

- **SUB-1** Every encoding of the WHATWG Encoding Standard MUST be accepted except `replacement` and `x-user-defined`.
- **SUB-2** The automatic Subtitle encoding choice MUST take the first step that succeeds:
  1. a UTF-8, UTF-16LE or UTF-16BE byte order mark selects that encoding, checked by Quinoa itself;
  2. strict UTF-8 (`fatal: true`), tried only when the bytes contain no `0x00`;
  3. UTF-16 without a byte order mark: UTF-16LE when at least a tenth of the bytes at odd offsets are `0x00` and fewer of those at even offsets are, UTF-16BE when it is the other way round;
  4. the best-ranked candidate of `CharsetDetector` that `TextDecoding` supports; the detector examines at most 256 KiB of the file: the first ones, or, when these hold only bytes below `0x80`, those from the first byte of `0x80` or more on;
  5. `windows-1252`.
  Why: `TextDecoder` does not sniff a byte order mark, BOM-less UTF-16LE text passes strict UTF-8 as text full of NUL characters, `chardet` recognizes UTF-16 only by its byte order mark, and it takes seconds for a whole file of 10 MiB, in which the page does not respond.
- **SUB-3** The chosen encoding MUST be decoded without `fatal`, so decoding never fails and invalid bytes become U+FFFD. The output MUST have no byte order mark and MUST be normalized to NFC; line endings MUST be left to the parser.
- **SUB-4** The decoding result MUST give the text, the encoding, how it was chosen (byte order mark, UTF-8, UTF-16, detector, fallback, manual) and whether the text contains U+FFFD. This policy MUST live in `core` over `TextDecoding` and `CharsetDetector`.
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
- **SUB-44** A new Encoding choice MUST keep the format that was recognized when the file was loaded. It MUST hide the Notices about what was wrong with the track's text (SUB-7, SUB-14, SUB-18) and report what is wrong with the new text.
- **SUB-7** When the decoded text contains U+FFFD, the track MUST be loaded and shown and the warning "wrong encoding suspected" MUST be reported (Appendix A).

### Parsing

- **SUB-8** The SRT parser MUST be Quinoa's own, dependency-free, synchronous function in `core` from decoded text to the subtitle model, running on the main thread. It MUST never throw.
- **SUB-9** The parser registry MUST recognize as SRT a file whose name ends in `.srt` in any case, whatever its content, and a file with another or no extension when its automatically decoded text has at least one valid timing line (SUB-15).
- **SUB-10** An SRT file larger than 10 MiB, checked through `PickedFile.size` before reading, MUST be rejected with the error "subtitles too large". The limit MUST be a `core` constant with no setting.
- **SUB-11** The parsed model MUST NOT be cached in storage or between Playback sessions; every open and every Subtitle encoding change MUST decode and parse the stored bytes again. Changing Frame rate correction or Subtitle offset MUST NOT parse again.
  Why: the bytes are the only source, so parser fixes reach old tracks with no cache versioning.
- **SUB-12** When a picked SRT file cannot be read, is not recognized by any parser, or is too large (SUB-10), an error Notice MUST be shown and the track MUST NOT be replaced; a previous track in that place stays.
- **SUB-13** Loading a new file into a track MUST reset its Frame rate correction and Subtitle offset to the defaults (SUB-30), except as STORE-9 states.
- **SUB-43** A file loaded into a track MUST be shown, also when the track it replaces was hidden. Its Subtitle encoding MUST be chosen automatically, and it MUST keep the font size that its place had in this Playback session. A newer load into the same track, and unloading the track, MUST cancel a load that is still going on.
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
  - a Cue is a valid timing line and every line up to the next timing line; blank lines are dropped, and text after a blank line continues the same Cue; a line that is empty after removing its tags is dropped like a blank one;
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

- **SUB-28** Each Subtitle track MUST have its own Frame rate correction: a source frame rate and a target frame rate, each picked by hand from 23.976, 24, 25, 29.97, 30, 50, 59.94 and 60, where 23.976, 29.97 and 59.94 are exactly 24000/1001, 30000/1001 and 60000/1001. Each of the two lists MUST have "Not set" first, and the correction MUST act only while both frame rates are picked. The app MUST NOT read the video's frame rate from the engine.
- **SUB-29** Frame rate correction MUST apply before Subtitle offset; the offset is in video time and MUST NOT change when the frame rate pair changes.
- **SUB-30** By default Frame rate correction MUST be off (factor 1.0), with both frame rates not set, and Subtitle offset 0.
- **SUB-31** Each Subtitle track MUST have its own Subtitle offset, stored in milliseconds, changed in steps of 100 ms or typed (PLAY-13), positive showing Cues later, with no range limit. It MUST be shown in seconds with a sign and one to three decimals, as many as it needs (`+1.3 s`, `+23.25 s`, `+23.125 s`), in the menu and in the message of SUB-37.
  - A typed offset MUST be accepted as seconds (`23`, `+23.25`, `-4,5`), minutes:seconds (`1:23.5`) or hours:minutes:seconds (`1:02:03`), with a point or a comma as the decimal separator. A leading sign holds for the whole value; no sign means positive. Each part after a colon MUST be below 60, or the text is not a value.
  - It MUST be rounded to 1 ms. The steps MUST be added to the current offset, also to a typed one.
- **SUB-32** The SRT file MUST never be rewritten.
  Why: corrections are a time mapping over the kept bytes.
- **SUB-33** The desktop UI MUST change the offset with Z/X (-100/+100 ms) for Track 1 and Shift+Z/Shift+X for Track 2 (Appendix B); the frame rate has no keys.

### Placement and style

- **SUB-34** Track 1 MUST be shown at the bottom of the video and Track 2 at the top of the video; positions MUST NOT be settable. Each track MUST be shown or hidden on its own; a hidden track MUST stay loaded.
- **SUB-35** All Active Cues of a track MUST be shown, stacked in model order: the earliest at the track's edge (bottom for Track 1, top for Track 2), later ones towards the centre of the video, with no limit on the stack. When an earlier Cue ends, the remaining ones MUST move towards the edge.
- **SUB-36** Font size MUST be set per track as a scale relative to the video height, so it looks the same in a window and in fullscreen. For the subtitles the video is its picture as shown, without the black bars around it (ARCH-9). Colour, font and position MUST use the fixed defaults of SUB-41.
- **SUB-40** The font size MUST be the CSS font size as a percentage of the video height. The default MUST be 5% for both Track 1 and Track 2 (the initial default font size of STORE-2), the range 2% to 10% and the step 0.5%; the value MUST be shown as `5.0 %`. It MAY also be typed (PLAY-13) as a number with a point or a comma. Every font size MUST be rounded to 0.1%, and one outside the range MUST become the nearest end of it. The step MUST be added to the current size, also to a typed one. The default, range, step and precision MUST be constants in `core`.
- **SUB-41** The fixed defaults of SUB-36 MUST be:
  - white text when no `<font color>` (SUB-21) applies, with a black outline of about 8% of the font size and no background box;
  - the font `system-ui, sans-serif`;
  - lines centred, at most 90% of the video width, with wrapping;
  - a distance of 5% of the video height from the track's edge, before the moves of PLAY-11, ERR-8 and POP-18;
  - for the hover and clicked-Word highlight of POP-15, a translucent background behind the Word.
- **SUB-37** Every change of Frame rate correction or Subtitle offset MUST apply at once and show an on-screen feedback message for 2 s (for example `Track 1 offset +0.3 s`), which is not a Notice (ERR-1). Every switch to another Audio track MUST show its language and name in the same way.
- **SUB-42** The feedback message of SUB-37 MUST be shown in the centre of the video area in both UIs, one at a time. A new message MUST replace the shown one and restart its 2 s. The message MUST NOT take pointer or touch input.

Rationale: [Subtitle parsing and active Cue lookup](../../.scratch/mvp/issues/25-subtitle-parsing-cue-lookup.md), [Subtitle text encodings in the MVP](../../.scratch/mvp/issues/15-subtitle-text-encodings.md), [Semantics of subtitle fps and offset for SRT](../../.scratch/mvp/issues/07-subtitle-fps-offset.md), [Player feature scope of the MVP](../../.scratch/mvp/issues/06-mvp-player-scope.md), [Error messages in the MVP](../../.scratch/mvp/issues/17-mvp-error-messages.md), [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).
