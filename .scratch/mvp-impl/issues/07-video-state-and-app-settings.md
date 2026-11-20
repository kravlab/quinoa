# 07: Video state and App settings

Source: the MVP specification (docs/specs/mvp.md); the rules cited below are normative, and the specification wins over this ticket.

**What to build:** Quinoa remembers each video: reopening the same file, even under another name, brings back the position (paused), the speed and the loaded Subtitle tracks with their encoding, Frame rate correction, Subtitle offset, font size and visibility, rebuilt from the stored bytes. App settings remember the volume, mute and the default font size per track. State is written on every change and every 5 s during playback, and a failure to save is reported once instead of repeatedly; if storage does not open at all the player works without saving.

**Blocked by:** 03: Full desktop player controls, 06: Frame rate correction, Subtitle offset and Cue navigation

**Status:** ready-for-agent

- [ ] The Video fingerprint is computed by rule v1: for a file of at most 131,072 bytes (including an empty file) the SHA-256 of the whole file read once; for a larger file the SHA-256 of the first 65,536 bytes followed by the last 65,536 bytes with no byte entering the hash twice; the key is the version, the size in decimal and the 64 lowercase hex characters of the SHA-256, with the size not mixed into the hash and the hash not truncated (OPEN-8).
- [ ] The bytes are read through `PickedFile.read()` and hashed through `Hasher.digest()`, on the main thread, with no timeout, in parallel with opening the file in the engine; sizes and offsets keep full precision for files above 4 GiB (OPEN-9).
- [ ] The Playback session accepts commands (play, seek, loading tracks) only once the fingerprint is computed and the Video state is found and applied, or found missing (OPEN-10).
- [ ] The rule version is the key prefix; `core` computes the current key on opening and, on a miss, the keys of older versions, and a Video state found under an older key is moved to the current key; the MVP has only v1 (OPEN-11).
- [ ] When `PickedFile.read()` or `Hasher.digest()` rejects, the video still opens from 0, no Video state is loaded or written in that Playback session, and the warning "video state unavailable" (`open.state-unavailable`) is reported as a Notice that hides after 6 s, with no inline surface and no actions; an engine error is handled by the 03 behaviour, not by this rule (OPEN-12, ERR-20).
- [ ] Two different files with the same size and the same first and last 64 KiB share one Video state, and the same video with other bytes gets a new key; no protection against either is added (OPEN-13).
- [ ] `Clock`, `IdGenerator` and `Hasher` are seams in `core` with `platform` implementations: `Clock` with the current time in Unix milliseconds and a delayed callback that returns a cancel function, `IdGenerator` returning a UUID v4 string, and `Hasher` returning a SHA-256 digest of bytes (ARCH-19, `Clock`, `IdGenerator` and `Hasher` parts).
- [ ] App records live in IndexedDB behind repository interfaces in `core`, and every record carries a schema version with migrations from the first release; the OPFS part comes in 09 (STORE-1, IndexedDB part).
- [ ] App settings are one record holding the volume (desktop UI only), mute, and the default font size of Track 1 and of Track 2, which is the size last chosen for that track and applies to a track of a video that has no Video state; the dictionary entries come in 09 and 10 and the UI choice in 13 (STORE-2, volume, mute and default font size part).
- [ ] A Video state is one record per Video fingerprint holding the playback speed, the position and each loaded Subtitle track (STORE-3).
- [ ] For each loaded Subtitle track a Video state holds the original SRT bytes and file name, its place, its Frame rate correction, Subtitle offset, font size, the manually chosen Subtitle encoding if any, and whether it is shown (STORE-4).
- [ ] Every IndexedDB record has a stable UUID from `IdGenerator`, a modification time from `Clock` and a tombstone instead of a hard delete; repositories can return changes after a cursor and accept external changes (STORE-5, SEAM-10).
- [ ] A video that has a Video state opens paused at the remembered position without a question; when its last Playback session reached the end from the engine it opens at 0; there is no threshold before the end (STORE-6).
- [ ] Remembered tracks are rebuilt from the stored bytes, decoded with the manual Subtitle encoding when one was chosen, and parsed again; a remembered track never needs its file (STORE-7).
- [ ] A track rebuilt from a Video state shows its problems only as inline marks, with no Notice (STORE-8).
- [ ] An SRT picked together with the video replaces the remembered Track 1 with its state reset, unless its bytes equal the remembered track's bytes, in which case the remembered track and its state stay; a remembered Track 2 stays when no file is picked for it (STORE-9, SUB-13 exception).
- [ ] App settings and a track's state are written at once on every change; loading and unloading a track count as changes; unloading a track removes it and its bytes from the Video state (STORE-10).
- [ ] The position is written every 5 s during playback, scheduled through `Clock` and rescheduled after each write, and on pause, seek, Stop, closing the Playback session and the page becoming hidden (STORE-11).
- [ ] Each Playback session writes the whole Video state record and the last writer wins; an open session does not pick up another tab's changes; App settings work the same way; the multi-tab test comes in 14 (STORE-12, single-tab behaviour).
- [ ] Video states are not removed in the MVP; a later removal would delete the bytes and turn the record into a tombstone (STORE-13).
- [ ] A video with a Video state restores its playback speed; a video without one still opens at speed 1.0 (PLAY-20, with Video state part).
- [ ] The stored volume and mute are applied when the app starts, and the default of 03 holds until App settings hold a volume (PLAY-21, stored volume part).
- [ ] When a write to IndexedDB fails the error "state not saved" (`store.state-not-saved`) is reported: the first failure gives an error Notice, further failures are only logged until a write succeeds, and after that the next failure gives a Notice again; a quota failure is shown as "storage full"; the next regular write is the retry and there is no Retry action (STORE-15).
- [ ] When IndexedDB does not open (for example a failed schema migration) the player works without saving and shows one error Notice "Settings and progress will not be saved" (`store.settings-not-saved`) (STORE-16).
- [ ] "Reload" of the "unexpected error" Notice saves the position before reloading (ERR-15).
- [ ] Video states are keyed only by the Video fingerprint, never by a handle or a path, and the fingerprint rule stays versioned by its key prefix; the reads stay the first and last 64 KiB (SEAM-8).
- [ ] The 5 s position write is tested with a fake `Clock` that advances `now()` and timers together; the 3 s wait comes in 14 (QA-3, 5 s write part).
- [ ] Fingerprint unit tests check fixed expected v1 keys with a real SHA-256 `Hasher` on generated bytes: an empty file, exactly 128 KiB, 128 KiB plus 1 byte and a large file, including one above 4 GiB through a fake `PickedFile`; the expected keys change only with a new rule version (QA-27).
- [ ] Tests at the levels QA-1 requires cover this ticket's rules, every new `platform` implementation passes a contract suite that also checks its fake (QA-2), and test data follows QA-20 and QA-21 (QA-1, QA-2, QA-20, QA-21).
- [ ] The gate as it exists at this point passes (QA-8).
