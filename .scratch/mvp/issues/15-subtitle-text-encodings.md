# Subtitle text encodings in the MVP

Type: grilling
Status: resolved

## Question

Which text encodings does the MVP accept for SRT files, and how is the encoding chosen before parsing (decoding bytes is its own step per [Architecture seams for requirements beyond the MVP](09-architecture-seams.md)): BOM, a UTF-8 validity check, a detector library, a manual choice in the UI, a remembered choice? What happens when decoding fails or the result looks wrong?

## Answer

Every encoding of the WHATWG Encoding Standard is accepted except `replacement` and `x-user-defined`. The encoding is chosen automatically, and the user can override it for each Subtitle track. Decided in a grilling session:

- Automatic choice, in order. The first step that succeeds wins:
  1. A UTF-8, UTF-16LE or UTF-16BE BOM selects that encoding. `TextDecoder` does not sniff a BOM (the label always wins), so Quinoa checks it itself.
  2. Strict UTF-8 (`TextDecoder` with `fatal: true`), only when the bytes contain no `0x00`. BOM-less UTF-16LE text passes strict UTF-8 as text full of NUL characters (checked in Node), so a file with `0x00` goes straight to step 3.
  3. The best candidate of the `chardet` npm package (MIT, about 11 kB gzipped; detects UTF-16/32, windows-1250 to 1258, KOI8-R, ISO-8859-x, Shift_JIS, EUC-JP, GB18030, Big5, EUC-KR) that `TextDecoder` supports. Rejected: `jschardet` 4.x (about 695 KiB gzipped), `chardetng-wasm` (unmaintained since 2021), and uchardet (no browser build; MPL/GPL/LGPL).
  4. `windows-1252`, fixed. The MVP has no setting for it. It is VLC's default fallback. A setting can be added later without other changes.
  This follows mpv's order: UTF-8 first, then a detector.
- Manual choice: the Subtitles menu has an Encoding item for each track. It lists "Auto" first, which runs the automatic choice again and clears the manual one. Then it lists every accepted encoding grouped by script (Unicode, Western European, Central European, Cyrillic, Greek, …, Chinese, Japanese, Korean). The current encoding is marked, and so is an automatic choice. A loaded track keeps its original bytes, so a new choice decodes and parses them again without picking the file again.
- Remembering: the manual choice is part of the Subtitle track's state, like its Frame rate correction and Subtitle offset. Whether it is remembered for the video is decided with the rest of the track's state in [MVP persistence model](16-mvp-persistence-model.md). There is no separate per-SRT-file record.
- Output of the decoding step: text without the BOM, normalized to NFC. Line endings (CRLF, CR) are left to the parser, because they belong to the format's syntax. NFKC stays only in the dictionary key of [Dictionary key normalization](14-dictionary-key-normalization.md).
- Bad results: the chosen encoding is decoded without `fatal`, so decoding never fails, and invalid bytes become U+FFFD.
  - Text with U+FFFD: the track is loaded and shown, and `core` reports a "wrong encoding suspected" warning.
  - Zero Cues after parsing: the track stays loaded but empty, with its bytes kept, and `core` reports an "unparsable subtitles" error. The user can change the Encoding or unload the track right away.
  - Both are typed codes. How they are shown, including a "Change encoding" action, is decided in [Error messages in the MVP](17-mvp-error-messages.md).
- Seams: the policy lives in `core`: the steps above, the manual choice, NFC and the U+FFFD flag. It works over two interfaces:
  - `TextDecoding` decodes bytes by a label, strictly or not.
  - `CharsetDetector` turns bytes into ranked labels.
  `platform` implements them on `TextDecoder` and `chardet`. The result is the text, the encoding, how it was chosen (BOM, UTF-8, detector, fallback, manual) and the U+FFFD flag. Downloaded bytes from a Subtitle provider will later go through the same policy.
- Unverified, left to tests: no primary source was found that Chromium (desktop and Android) decodes every WHATWG encoding, and there is no data on how accurate `chardet` is on short SRT files. Both are an input to [Testing strategy for the MVP](20-mvp-testing-strategy.md). Neither changes the decision, because the manual choice covers detector misses.
- Facts reported by a research subagent, from primary sources: the WHATWG Encoding Standard, MDN, and the package READMEs and LICENSE files on npm and GitHub. The mpv `--sub-codepage` docs and VLC's `modules/codec/subsdec.c` were also sources. OpenSubtitles REST downloads are always UTF-8, which the subagent read only through a search summary.
