# Architecture seams for requirements beyond the MVP

Type: grilling
Status: open
Blocked by: 08

## Question

On the PWA stack chosen in [Stack choice: PWA or Kotlin Multiplatform](08-stack-choice.md) (TypeScript, Vite, Svelte, `<video>`), which seams must the MVP architecture have so that the requirements beyond the MVP, as revised there, can be added without rework? Decide the boundaries and responsibilities of at least: the player engine (native `<video>` now, an own demux/WebCodecs/WASM pipeline later), subtitle formats and parsing (text formats, embedded tracks later), the subtitle provider (OpenSubtitles as one provider), translation sources (StarDict, Lingvo DSL, MDict, translator sites opened in a browser tab, AI APIs), favorites and export (`.apkg`, CSV/TSV, AnkiConnect), the sync interface for third-party libraries, persistence of settings, history and per-file state (with file handles in Chromium and re-picking on iOS), and the split between shared code and separate desktop and mobile UIs.
