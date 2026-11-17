# Quinoa is a PWA, with the requirements a PWA cannot meet revised

The requirements ask for a PWA if it can meet them, otherwise Kotlin Multiplatform. Checked on Linux, Windows, macOS, Android and iOS, a PWA cannot meet some of them at all (translator sites shown inside the app, Apple Dictionary, reopening a picked file later on iOS), while Kotlin Multiplatform met every requirement at least partly. We still chose a PWA (TypeScript, Vite, Svelte, `<video>`; Chromium on desktop and Android, Safari on iOS as a Home Screen app) and revised those requirements instead: translator sites open in a browser tab, Apple Dictionary and DeepL are dropped, Lingvo is DSL only, video formats beyond what the browser plays need an own pipeline later, subtitles are text formats only, and iOS re-picks files from the history. The full list and the reasoning are in `.scratch/mvp/issues/08-stack-choice.md`.

## Considered Options

- Kotlin Multiplatform with Compose Multiplatform: real webviews (Android WebView, WKWebView, JCEF on desktop), native engines (Media3, libVLC/vlcj, libmpv, AVPlayer) and Apple Dictionary text on macOS; its weak points were drawing Compose over video and webviews on desktop (experimental interop blending, none on Linux) and GPL/LGPL engine licensing. Not chosen.
