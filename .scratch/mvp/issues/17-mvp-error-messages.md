# Error messages in the MVP

Type: grilling
Status: open

## Question

Which errors does the MVP report to the user (an unplayable video, an unreadable or unparsable SRT, a failed dictionary import, a missing file permission, full storage and so on), how is each shown on desktop and on Android (pop-up kind, placement, lifetime, dismissal, actions such as retry or pick again), and which are only logged? Errors are typed codes that the UI turns into text, per [Architecture seams for requirements beyond the MVP](09-architecture-seams.md).

Input from [Subtitle text encodings in the MVP](15-subtitle-text-encodings.md): decoding a Subtitle track gives two codes, and each may offer a "Change encoding" action.
- A "wrong encoding suspected" warning: the text has U+FFFD, and the track is shown.
- An "unparsable subtitles" error: zero Cues, and the track stays loaded but empty.

Input from [MVP persistence model](16-mvp-persistence-model.md):
- A warning in the dictionary settings when the browser denies `navigator.storage.persist()`: the data may be deleted.
- A "state not saved" code when a write of App settings or a Video state to IndexedDB fails.
