# MVP persistence model

Type: grilling
Status: resolved

## Question

What does the MVP remember, and in which IndexedDB records of [Architecture seams for requirements beyond the MVP](09-architecture-seams.md)? Decide the app settings, and per Video fingerprint which parts of the Playback session are restored when the same video is opened again: loaded Subtitle tracks and how their files come back, per-track font size, Frame rate correction and Subtitle offset, speed, position. Decide when state is saved and what happens to remembered tracks whose files are gone, including which `FileAccess` implementation Android uses, now that [File access permissions of an installed PWA on Chrome Android](11-chrome-android-fsa-persistence.md) is out of scope.

Input from [Subtitle text encodings in the MVP](15-subtitle-text-encodings.md): a manually chosen Subtitle encoding is part of the Subtitle track's state. Whether it is remembered is decided with the rest of that state.

## Answer

The MVP remembers App settings and one Video state per Video fingerprint. A Video state keeps each Subtitle track's own bytes, so tracks come back on every platform without file access. Decided in a grilling session:

- App settings, one record for all videos:
  - volume (desktop only) and mute;
  - the UI choice: auto, desktop or mobile, auto by default (`pointer: coarse`);
  - for each imported dictionary, whether it is enabled and the order of its Tab in the Translation pop-up;
  - the default font size of Track 1 and of Track 2: the size last chosen for that track. It applies to a track of a video that has no Video state.
- Video state, one record per Video fingerprint:
  - for each loaded Subtitle track: the original SRT bytes and file name, its place (Track 1 or Track 2), Frame rate correction, Subtitle offset, font size, a manually chosen Subtitle encoding, and whether it is shown or hidden;
  - the playback speed and the position.
- Opening a video that has a Video state:
  - It opens paused at the remembered position, without a question.
  - When the last session reached `ended` from the engine, it starts at 0. There is no threshold before the end, so a video closed during the end credits opens there.
  - Tracks are rebuilt from the stored bytes: they are decoded and parsed again, with the manual encoding if one was chosen. A remembered track never needs its file, so "the track's file is gone" cannot happen.
- An SRT picked together with the video, per [Stack choice: PWA or Kotlin Multiplatform](08-stack-choice.md):
  - It replaces the remembered track in the same place, with that track's state reset, as for any newly loaded file.
  - A file with the same bytes as the remembered track keeps the track and its state.
  - A remembered track in the other place stays when no file is picked for it.
- When state is saved:
  - App settings and a track's state are written at once on every change; loading and unloading a track also count.
  - Unloading a track removes it and its bytes from the Video state.
  - The position is written every 5 s during playback, and on pause, seek, Stop, closing the session and `visibilitychange` to `hidden`.
  - This replaces "saves that state when it closes" of [Architecture seams for requirements beyond the MVP](09-architecture-seams.md), because a closed or killed tab or app may never run a closing write.
- `FileAccess`, now that [File access permissions of an installed PWA on Chrome Android](11-chrome-android-fsa-persistence.md) is out of scope:
  - History is beyond the MVP. So a video is opened only through the file dialog, and its Video state is found by the Video fingerprint of the picked file. The MVP stores no file handles.
  - Android and iOS use the always-re-pick implementation on `<input type=file multiple>`; desktop Chromium uses File System Access.
  - Storing handles, and choosing the Android implementation for reopening, come with history, without changing the seam.
- Retention: Video states are never removed in the MVP; clearing comes with history and its UI. A later removal follows the tombstone rule of [Architecture seams for requirements beyond the MVP](09-architecture-seams.md): the bytes are deleted and the record becomes a tombstone.
- Persistent storage:
  - `core` requests `navigator.storage.persist()` before the first dictionary import, and again at every start until storage is persisted.
  - Best-effort data is evicted in full under storage pressure, which would take imported dictionaries whose original files may be gone.
  - When the browser denies it, the dictionary settings show a warning that the data may be deleted.
- Several tabs or windows on one video: each session writes the whole record and the last writer wins; an open session does not pick up another tab's changes. App settings work the same way.
- Inputs to [Error messages in the MVP](17-mvp-error-messages.md):
  - the warning that persistent storage was denied;
  - a "state not saved" code when a write to IndexedDB fails.
- Facts reported by a research subagent, from primary sources: MDN Storage quotas and eviction criteria, the WHATWG Storage Standard, web.dev Persistent storage, the WebKit blog (storage policy, tracking prevention), mdn/browser-compat-data, developer.chrome.com (File System Access, New in Chrome 132, persistent permissions), and the WICG File System Access spec. They report:
  - Best-effort data is evicted per origin and in full, origins granted `persist()` are skipped, and Chromium and Safari grant `persist()` without a prompt by heuristics (installed, engagement, Home Screen on iOS).
  - That OPFS is evicted together with IndexedDB is the subagent's inference.
  - Not verified: that an installed PWA always gets `persist()`; whether Chrome Android keeps File System Access permissions across sessions (caniuse also contradicts browser-compat-data on Android support).
