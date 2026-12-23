# Quinoa MVP specification, part 2

This file continues [mvp.md](mvp.md) and holds sections 10 to 15 and Appendices A and B. Both files are one specification, and the conventions of section 2 apply.

## 10. Errors and Notices

### Codes and levels

- **ERR-1** Every error, warning and log-only event MUST be a typed code in `core` with a level: error (the action failed or its result is unusable), warning (the action was done but its result can be wrong), or log-only (never shown). The on-screen feedback of SUB-37 is a separate channel: it is not a Notice and has no level.
- **ERR-2** `core` MUST keep a code catalog as data: for each code its level, whether it gives a Notice, its inline surface, and its actions as command ids of the command catalog (UI-8). Appendix A lists the MVP codes.
- **ERR-18** A code identifier MUST be a string `<area>.<kebab-name>`, where the area is one of `open`, `play`, `sub`, `dict`, `store`, `app` and `build`. Identifiers MUST be stable and never reused. The quoted labels in this specification only name the codes; Appendix A gives both.

### Surfaces

- **ERR-3** A code MUST be shown inline, a Notice, or both, as Appendix A states. There MUST be no modal dialogs.
- **ERR-4** An inline code MUST be part of the observable state of its object (Subtitle track, dictionary, Tab, engine) and MUST be shown at that object for as long as the object is in that state: the track's row in the Subtitles menu, the dictionary's row in the dictionary settings, a Tab, or the video area. An inline mark MUST go away when its cause is removed.
- **ERR-5** Notices MUST be an observable queue in `core`. A repeat of a shown code with the same parameters MUST NOT be added again. At most 3 Notices MUST be visible, the newest on top.
- **ERR-6** A warning Notice MUST hide itself after 6 s, except "close other windows" and "new version available", which are the only warnings that do not hide after 6 s (ERR-20); the timer MUST stop while the pointer is over it. An error Notice MUST stay until it is closed with its × button or one of its actions is used. A Notice whose cause is gone (for example, its track was unloaded) MUST hide itself. The hide timer and the layout MUST live in `ui/desktop` and `ui/mobile`. Closing a Notice MUST be a call to the queue of ERR-5 and not a command of the command catalog (UI-8), because a completed command ends the series of ERR-21, and a warning that hides itself must not.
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
- **BUILD-4** HTML, Worker scripts and the service worker script MUST be served with the header `Content-Security-Policy` holding `default-src 'self'`, `script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self'`, `connect-src 'self'` and `media-src 'self' blob:`, with the exact directive set confirmed by QA-13.
  Why: a `<meta>` CSP does not cover Workers, WebAssembly is blocked without `'wasm-unsafe-eval'`, and a picked video reaches `<video>` only as a `blob:` URL.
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
