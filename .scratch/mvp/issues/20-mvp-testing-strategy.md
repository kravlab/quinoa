# Testing strategy for the MVP

Type: grilling
Status: open

## Question

How is the MVP tested: which levels of tests cover `core`, `platform`, and the desktop and mobile UIs of [Architecture seams for requirements beyond the MVP](09-architecture-seams.md), with which tools on the Vite stack, how behavior in Chromium on Linux and Android is checked (including the Worker, IndexedDB, OPFS, and SQLite parts), and which test data (SRT files, small StarDict dictionaries) the tests use and where it comes from?

Input from [Subtitle text encodings in the MVP](15-subtitle-text-encodings.md): a set of SRT fixtures in the main encodings, run in Chromium and WebKit, must check both the automatic choice and the decoding. The encodings are UTF-8 and UTF-16 with and without a BOM, windows-1250, windows-1251, windows-1252, KOI8-R, Shift_JIS, GBK, Big5 and EUC-KR. Two facts are still unverified: that Chromium decodes every WHATWG encoding, and how accurate `chardet` is on short SRT files.

Input from [Error messages in the MVP](17-mvp-error-messages.md): check what `canPlayType` answers and which `<video>` errors come for unsupported formats in Chromium and Safari; success of opening a video is detected by metadata, which the tests have to confirm.
