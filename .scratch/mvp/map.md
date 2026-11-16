# Map: Quinoa MVP specification

Label: wayfinder:map

## Destination

A hand-off-ready specification of the Quinoa MVP (video playback, SRT, Linux and Android, clickable subtitles, subtitle fps and offset, StarDict), with the stack chosen (PWA or Kotlin Multiplatform) and an architecture that keeps the path open to every requirement in `draft.md`.

## Notes

- Domain: a cross-platform video player for learning foreign languages, playing video with one or two clickable subtitle tracks. Source requirements: `draft.md`.
- Requirements beyond the MVP are not specified on this map; they act only as constraints on the stack and architecture decisions.
- Stack rule from `draft.md`: a PWA if it can meet the requirements, otherwise Kotlin Multiplatform.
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

## Not yet specified

- Shape and contents of the final MVP specification document.
- MVP persistence model: settings, playback position, per-file state (including whether loaded tracks, per-track font size, per-track Frame rate correction and Subtitle offset, and speed are remembered per file).
- Build and distribution for Linux and Android (including whether a sandboxed Linux build, such as Flatpak, can read the same-name SRT next to a video).
- Testing strategy.
- Converting subtitles into a format the app can use quickly and efficiently (depends on the stack). For dictionaries the SQLite representation is chosen; still open: where import and inflected-form generation run (Lucene is JVM-only, a PWA has no equivalent), key normalization rules per language (including elision such as French `l'homme`, since a word keeps its apostrophe; the language is a property of the dictionary, not of the subtitle track), and Hunspell data licenses.
- Reporting errors as pop-up messages in the MVP.
- If the stack leans to a PWA: a device test of whether Chrome Android 132+ keeps File System Access permissions across sessions (file history, restoring position, the StarDict folder).
- If the stack leans to Kotlin Multiplatform: a prototype measuring CPU frame copy into Compose on Linux at 1080p/4K (vlcj callback path or libmpv readback), and the project license given the engine licenses (vlcj GPLv3 or commercial, libmpv GPL or LGPL build, FFmpeg build flags, Chromium redistribution for JCEF); for the later translator feature, whether translator sites work in desktop JCEF with a mobile user agent and how `SwingPanel` z-order affects pop-ups over the webview.

## Out of scope

- Detailed specification of `draft.md` features beyond the MVP: OpenSubtitles search and download, Lingvo, MDict and Apple Dictionary sources, webview translators, AI translation APIs, favorites and export to Anki, sync, playlists and the playback queue, history, configurable hotkeys, mouse and gestures, UI localization, subtitle formats other than SRT, platforms other than Linux and Android. They are considered only as constraints in the stack and architecture tickets.
- The sentence button and sentence detection: no MVP translation source translates sentences, so they are decided with the first sentence source (webview translator or AI API), see [Clickable subtitle behavior in the MVP](issues/05-clickable-subtitles-behavior.md).
