# Can a PWA meet Quinoa's requirements on Linux and Android?

Type: research
Status: resolved

## Question

Can a PWA meet the requirements in `draft.md` on Linux desktop and Android, both for the MVP and as constraints for the full product? For each point, state supported / partially supported / unsupported, with the browsers covered and primary sources:

- Playback of common video containers and codecs (including MKV, HEVC/H.265, AC3/E-AC3/DTS audio, embedded subtitle tracks) without server-side transcoding.
- Opening local files by user choice and reopening them later (history, restoring position): persistent file handles.
- Reading a StarDict dictionary from a user-specified path on disk.
- Showing third-party online translator sites (Google, Yandex and others) inside the app as a webview, not an iframe, so that sites that forbid framing load correctly.
- Access to Apple Dictionary, ABBYY Lingvo and MDict dictionaries.
- Fullscreen, keyboard shortcuts (including arrow keys), mouse and touch gestures.
- Offline work and installation on Linux and Android.

## Research

Findings: branch `research/pwa-feasibility` (commit `fa54a07`), file `.scratch/mvp/research/pwa-feasibility.md`. Throwaway branch, never merged.

## Answer

Partially. The MVP is feasible as a PWA only if Chromium is the target browser on both Linux and Android; the full product hits two hard blockers. Detail, verdict table, and primary sources: the findings file linked under Research.

MVP requirements:

- Supported in Chromium and Firefox: MP4/WebM with H.264/VP9/AV1 and AAC/Opus; SRT parsed in JS; fullscreen; keyboard shortcuts including arrows; mouse and touch gestures (Pointer Events); offline via a service worker.
- Chromium only: reopening local files later. Handles stored in IndexedDB persist without a prompt in an installed PWA on Chromium Linux (122+); Chrome Android has pickers and handles since 132, but persistence there is undocumented. Firefox has only `<input type=file>`, so the user re-picks the file each session.
- StarDict: parsing is fully doable in JS (`DecompressionStream` inflates dictzip). The user cannot type a path; the folder must be picked, and re-access without re-picking works only in Chromium.
- Installation: Chromium on Linux, Chrome on Android with GMS. Firefox Linux cannot install; Firefox Android adds only a home-screen shortcut.

Full-product constraints:

- Hard blockers: third-party translator sites in a webview (Google, Yandex and DeepL forbid framing; Controlled Frame exists only in ChromeOS-only Isolated Web Apps), and Apple Dictionary (a native macOS API).
- Not provided by browsers, would need a self-built WASM/JS pipeline: AC3/E-AC3/DTS audio (absent in standard Chrome and Firefox builds), embedded subtitle tracks, and audio-track switching (flag-only).
- Partial: MKV (Chromium; Firefox 145+); HEVC (hardware or system ffmpeg dependent); Lingvo DSL and MDict by parsing files (LSD and some MDict encryption out of reach).

Open uncertainties (listed in the findings): Chrome Android persistence of file permissions and caniuse contradicting MDN for File System Access on Android (both need a device test), MKV subtitle exposure in Firefox, and WASM pipeline performance.
