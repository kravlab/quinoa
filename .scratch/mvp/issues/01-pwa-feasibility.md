# Can a PWA meet Quinoa's requirements on Linux and Android?

Type: research
Status: open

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
