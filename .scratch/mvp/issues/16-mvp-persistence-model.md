# MVP persistence model

Type: grilling
Status: open

## Question

What does the MVP remember, and in which IndexedDB records of [Architecture seams for requirements beyond the MVP](09-architecture-seams.md)? Decide the app settings, and per Video fingerprint which parts of the Playback session are restored when the same video is opened again: loaded Subtitle tracks and how their files come back, per-track font size, Frame rate correction and Subtitle offset, speed, position. Decide when state is saved and what happens to remembered tracks whose files are gone, including which `FileAccess` implementation Android uses, now that [File access permissions of an installed PWA on Chrome Android](11-chrome-android-fsa-persistence.md) is out of scope.

Input from [Subtitle text encodings in the MVP](15-subtitle-text-encodings.md): a manually chosen Subtitle encoding is part of the Subtitle track's state. Whether it is remembered is decided with the rest of that state.
