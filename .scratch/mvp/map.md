# Map: Quinoa MVP specification

Label: wayfinder:map

## Destination

A hand-off-ready specification of the Quinoa MVP (video playback, SRT, Linux and Android, clickable subtitles, subtitle fps and offset, StarDict), on the chosen PWA stack, with an architecture that keeps the path open to every product requirement as revised by [Stack choice: PWA or Kotlin Multiplatform](issues/08-stack-choice.md).

## Notes

- Domain: a cross-platform video player for learning foreign languages, playing video with one or two clickable subtitle tracks.
- Requirements beyond the MVP are not specified on this map; they act only as constraints on the stack and architecture decisions.
- Stack rule: a PWA if it can meet the requirements, otherwise Kotlin Multiplatform.
- Skills: `grilling` and `domain-modeling` for grilling tickets, `research` for research tickets, `prototype` for prototype tickets.
- Tracker: local markdown, this file plus one file per ticket in `issues/NN-<slug>.md`.
- The map and its tickets are written in English.

## Decisions so far

<!-- the index: one line per closed ticket, enough to judge relevance, then zoom the link for the detail the ticket holds -->

- [Can a PWA meet Quinoa's requirements on Linux and Android?](issues/01-pwa-feasibility.md): MVP feasible only with Chromium as the target browser; full product blocked by translator sites in a webview and Apple Dictionary, AC3/DTS and embedded subtitles need a WASM pipeline.
- [Video playback options for Kotlin Multiplatform on Linux desktop and Android](issues/02-kmp-video-playback.md): no engine fits both targets out of the box; libVLC on both, or Media3 on Android plus libVLC/vlcj or libmpv on desktop; on Linux the engine must hand frames to Compose for a clickable subtitle layer.
- [Webview options for Kotlin Multiplatform on Linux desktop and Android](issues/03-kmp-webview.md): top-level webviews avoid framing blocks; system Android WebView via `AndroidView` on Android, JCEF in `SwingPanel` on Linux (about 100-156 MB added); no official Compose WebView, and the only cross-platform wrapper depends on archived KCEF.
- [StarDict format, parsers, and a fast lookup representation](issues/04-stardict-format.md): no parser fits both stacks (JVM `stardict4j` is GPL-3.0, JS options have gaps), so own importer; convert each dictionary into one SQLite file with normalized keys, synonyms and Hunspell-generated inflected forms as extra keys.
- [Clickable subtitle behavior in the MVP](issues/05-clickable-subtitles-behavior.md): words only (apostrophe and hyphen keep a word whole, digit-only words not clickable), no sentence button; a click pauses and the pop-up resumes on close; one tab per enabled StarDict dictionary, no language matching; anchored panel on desktop, bottom sheet on Android.
- [Player feature scope of the MVP](issues/06-mvp-player-scope.md): two tracks (track 1 bottom, track 2 top), standard controls, fullscreen, speed 0.5-2.0, Cue navigation on fixed keys (Linux) and panel buttons (Android), font size per track only, separate desktop and Android UIs; same-name SRT auto-loaded on Linux only.
- [Semantics of subtitle fps and offset for SRT](issues/07-subtitle-fps-offset.md): per track, a hand-picked source/target frame rate pair rescales Cue times, then an offset in ms (step 100 ms, positive = later) shifts them; set in the Subtitles menu, offset also on Z/X and Shift+Z/X on Linux; the SRT file is never rewritten.
- [Stack choice: PWA or Kotlin Multiplatform](issues/08-stack-choice.md): PWA in TypeScript, Vite and Svelte with `<video>`, Chromium on Linux/Windows/macOS/Android plus Safari on iOS as a Home Screen app; requirements revised (translator sites in a browser tab, no Apple Dictionary or DeepL, Lingvo DSL only, native video formats now and an own pipeline later, text subtitles only, StarDict imported once, re-pick from history on iOS); same-name SRT replaced by multi-file pick.
- [Architecture seams for requirements beyond the MVP](issues/09-architecture-seams.md): framework-free `core` with every seam as an interface (PlayerEngine, subtitle parser registry, Translation source registry, DictionaryImporter, SubtitleProvider, FileAccess, repositories, Exporter, SyncAdapter, command catalog), `platform` on Web APIs, separate desktop and mobile Svelte UIs picked at startup; records in IndexedDB keyed by Video fingerprint with UUIDs and tombstones, dictionaries in SQLite in a Worker; UI strings from a message catalog, English only in the MVP.
- [SQLite engine for dictionaries in the browser](issues/12-sqlite-wasm-engine.md): official `@sqlite.org/sqlite-wasm` with the `opfs-sahpool` VFS in the dictionary Worker, no COOP/COEP headers needed; one pool owner per origin, so other tabs proxy to the owning tab's Worker.
- [Inflected forms and Hunspell data in the browser](issues/13-inflected-forms-hunspell.md): own TypeScript affix expander in the import Worker, from MIT `hunspell-reader`, storing forms only for the dictionary's own headwords; user-supplied or on-demand Hunspell data, never bundled; irregular forms and compounds need other sources.
- [Dictionary key normalization](issues/14-dictionary-key-normalization.md): one language-independent key (apostrophe and hyphen variants unified, NFKC, full case fold, periods and edge punctuation removed) behind a versioned `KeyNormalizer`, plus a diacritic-free key on miss; then apostrophe parts (last first) and hyphen parts; Hunspell forms join through the same key, ranked after Headwords and synonyms.
- [Subtitle text encodings in the MVP](issues/15-subtitle-text-encodings.md): all WHATWG encodings; auto choice BOM, then strict UTF-8 (no `0x00`), then MIT `chardet`, then `windows-1252`; per-track Encoding menu re-decodes kept bytes, the choice is track state; NFC output; U+FFFD warns, zero Cues leaves an empty track with an error; policy in `core` over `TextDecoding` and `CharsetDetector`.
- [MVP persistence model](issues/16-mvp-persistence-model.md): App settings (volume and mute, UI choice, dictionary enablement and Tab order, default font size per track) and one Video state per Video fingerprint (each track's SRT bytes and state, speed, position; opens paused there, from 0 after `ended`); written on change and every 5 s; no file handles in the MVP (`<input>` on Android and iOS); no retention limit; `persist()` requested before the first import; last writer wins across tabs.
- [Error messages in the MVP](issues/17-mvp-error-messages.md): error, warning or log-only per typed code; inline at the track, dictionary, Tab or video area plus Notices at the top (Track 2 moves below), no dialogs; warnings hide after 6 s, errors stay until closed; one Notice per series for repeated failures; a failed video open keeps the current session; extra files in Open are ignored with a warning; atomic dictionary import; code catalog and Notice queue in `core`; console log only.
- [Build, hosting and installation of the PWA](issues/18-build-hosting-installation.md): public static build on an own domain (origin never changes, provider not fixed: HTTPS, CSP header on pages and workers with `'wasm-unsafe-eval'`, `no-cache` for HTML/SW/manifest, `application/wasm`, no COOP/COEP); fully offline, own origin only; `vite-plugin-pwa` `generateSW`; updates on a Reload Notice, checked at launch only, old tabs yield; manifest `id` `/`, standalone; in-app Install button; CI deploys `main`, previews per branch.
- [Testing strategy for the MVP](issues/20-mvp-testing-strategy.md): `core` unit tests in Node, `platform` integration with contract suites and UI component tests in Vitest Browser Mode, Playwright end-to-end tests on the production build; branded Chrome plus a WebKit subset for encodings and `<video>`; the full gate (including an Android emulator smoke suite) blocks the deploy of the tested artifact; `core` coverage gated; two-build update tests; only the project's own generated fixtures (SRT via `iconv-lite`, StarDict cross-checked with pyglossary, synthetic ffmpeg videos), Hunspell tests fetched at a pinned commit.

## Not yet specified

- Converting subtitles into a format the app can use quickly and efficiently.
- Beyond the MVP, as constraints only: an MDict parser of its own (`js-mdict` is AGPL-3.0 from v7 and Node-only, `mdict-js` has no license); a device check that `muted` works in iOS Safari for the mute button.

## Out of scope

- Detailed specification of features beyond the MVP: OpenSubtitles search and download, Lingvo DSL and MDict sources, translator sites opened in a browser tab, AI translation APIs, favorites and export to Anki, sync, playlists and the playback queue, history, configurable hotkeys, mouse and gestures, UI localization, subtitle formats other than SRT, platforms other than Linux and Android, opening files from the OS file manager (manifest `file_handlers`, desktop Chromium only; see [Build, hosting and installation of the PWA](issues/18-build-hosting-installation.md)). They are considered only as constraints in the stack and architecture tickets.
- The sentence button and sentence detection: no MVP translation source translates sentences, so they are decided with the first sentence source (webview translator or AI API), see [Clickable subtitle behavior in the MVP](issues/05-clickable-subtitles-behavior.md).
- [Download from OpenSubtitles with a JWT in the browser](issues/10-opensubtitles-download-cors.md): whether a logged-in OpenSubtitles download passes CORS; out of scope because OpenSubtitles download is beyond the MVP.
- [File access permissions of an installed PWA on Chrome Android](issues/11-chrome-android-fsa-persistence.md): whether an installed PWA on Chrome Android keeps File System Access permissions across sessions; out of scope because history is beyond the MVP.
