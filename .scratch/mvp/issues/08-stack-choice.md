# Stack choice: PWA or Kotlin Multiplatform

Type: grilling
Status: resolved
Blocked by: 01, 02, 03

## Question

Following the stack rule (a PWA if it can meet the requirements, otherwise Kotlin Multiplatform), which stack does Quinoa use, and with which key libraries (video engine, webview)? Inputs: [Can a PWA meet Quinoa's requirements on Linux and Android?](01-pwa-feasibility.md), [Video playback options for Kotlin Multiplatform on Linux desktop and Android](02-kmp-video-playback.md), [Webview options for Kotlin Multiplatform on Linux desktop and Android](03-kmp-webview.md).

## Answer

Quinoa is a PWA in TypeScript, Vite and Svelte, playing video through the `<video>` element, with no webview; the requirements a PWA cannot meet are revised below. Decided in a grilling session after subagents checked every requirement for both stacks on Linux, Windows, macOS, Android and iOS/iPadOS against primary sources (MDN and browser-compat-data, WebKit, Chrome, Apple, Android, Kotlin and library docs).

Why: no platform lets a PWA show translator sites inside the app (they forbid framing; Controlled Frame exists only in Isolated Web Apps), no web API reaches Apple Dictionary, and Safari on iOS cannot reopen a picked file later. Kotlin Multiplatform met every requirement at least partly. The user chose a PWA with revised requirements over Kotlin Multiplatform.

Target browsers:

- Chromium (Chrome, Edge) on Linux, Windows, macOS and Android with the full feature set; Safari on iOS/iPadOS with the revisions below. Firefox and desktop Safari are not supported.
- On iOS the app runs only as a Home Screen web app: it fills the screen (iPhone has no element fullscreen, so this mode is its fullscreen; iPad also has `requestFullscreen`) and is exempt from Safari's 7-day deletion of script-writable data.

Revised requirements:

- Online translators (Google, Yandex and others): a Tab offers to open the translator site with the Word in a separate browser tab or window, instead of a webview inside the app.
- Apple Dictionary is dropped as a Translation source.
- DeepL is dropped: its API forbids calls from browsers and would need a server. AI sources are OpenAI and other APIs that allow CORS, plus Ollama in Chromium (needs `OLLAMA_ORIGINS`); Safari on iOS blocks `http://localhost` as mixed content, so Ollama is unavailable there.
- ABBYY Lingvo: DSL dictionaries only (parseable in JS); compiled LSD files and an installed Lingvo app are out of reach.
- Video formats: in the MVP only what the browser plays natively (MP4 with H.264, AAC and HEVC where decoded in hardware; WebM with VP8, VP9, AV1 and Opus). The architecture keeps an extension point for an own pipeline (JS demuxer such as Mediabunny, WebCodecs, WASM decoders) for MKV, MPEG-TS, AVI, AC-3, DTS and the rest.
- Subtitle formats: text formats only (SRT, WebVTT, ASS/SSA, MicroDVD, SubViewer, TTML, SAMI). ASS is drawn by the app's own layout with a subset of tags (colour, font, position) so Words stay clickable; embedded text tracks come with the pipeline above; bitmap subtitles (PGS, VobSub) are not supported, since they cannot be clickable without OCR.
- History on iOS: an entry from the history asks the user to pick the same file again, then restores its tracks, settings and position; the file is matched by name and size or a fingerprint.
- StarDict: on every platform the user picks the dictionary once and the app imports it into its own SQLite representation; the original files are no longer needed.
- Volume on iOS: as on Android, a mute button and the hardware keys (`HTMLMediaElement.volume` is fixed at 1 in iOS Safari).
- Export: `.apkg` (built in the browser by a JS library) and CSV/TSV on every platform; on desktop, cards can also be added directly through AnkiConnect when the user has configured it.
- OpenSubtitles: search works from the browser; whether a logged-in download (`/download` with JWT) passes CORS is settled by [Download from OpenSubtitles with a JWT in the browser](10-opensubtitles-download-cors.md).

Change to [Player feature scope of the MVP](06-mvp-player-scope.md): a PWA cannot read a file next to a picked one (a file handle has no parent), so instead of loading the same-name SRT automatically, the open dialog accepts several files at once and an SRT with the video's base name becomes track 1.
