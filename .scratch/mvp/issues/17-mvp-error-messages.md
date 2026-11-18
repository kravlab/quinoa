# Error messages in the MVP

Type: grilling
Status: resolved

## Question

Which errors does the MVP report to the user (an unplayable video, an unreadable or unparsable SRT, a failed dictionary import, a missing file permission, full storage and so on), how is each shown on desktop and on Android (pop-up kind, placement, lifetime, dismissal, actions such as retry or pick again), and which are only logged? Errors are typed codes that the UI turns into text, per [Architecture seams for requirements beyond the MVP](09-architecture-seams.md).

Input from [Subtitle text encodings in the MVP](15-subtitle-text-encodings.md): decoding a Subtitle track gives two codes, and each may offer a "Change encoding" action.
- A "wrong encoding suspected" warning: the text has U+FFFD, and the track is shown.
- An "unparsable subtitles" error: zero Cues, and the track stays loaded but empty.

Input from [MVP persistence model](16-mvp-persistence-model.md):
- A warning in the dictionary settings when the browser denies `navigator.storage.persist()`: the data may be deleted.
- A "state not saved" code when a write of App settings or a Video state to IndexedDB fails.

## Answer

The MVP shows errors and warnings at the object they belong to and as Notices over the player, with no modal dialogs; every code is also logged to the console. Decided in a grilling session:

- Levels: each typed code in `core` has a level: error (the action failed or its result is unusable), warning (the action was done but its result may be wrong), or log-only (never shown). Shown codes are logged too. The on-screen messages of [Semantics of subtitle fps and offset for SRT](07-subtitle-fps-offset.md) (`Track 1 offset +0.3 s`) are feedback on a command, a separate channel.
- Surfaces:
  - Inline: at the object the code belongs to, for as long as the object is in that state: the track's row in the Subtitles menu, the dictionary's row in the dictionary settings, a Tab of the Translation pop-up, the video area.
  - Notice: over the player, at the moment the event happens.
  - One code may give both. There are no modal dialogs.
- Video that cannot be opened (format not supported by the browser, file not readable): success means the engine reported metadata, not a `canPlayType` answer.
  - The current Playback session closes only after the new video has loaded, so on failure it stays open.
  - An error Notice names the file and the reason, with an "Open file" action.
  - The SRT files picked with it are dropped, and no Video state is created.
  - With no session open, the empty video area shows the same text inline with the same action.
- Engine error during playback (decode error, file no longer readable):
  - The video pauses; the session stays open and its position is kept.
  - The video area shows an inline error with "Retry" (reopen the same file at the current position) and "Open file".
  - Tracks and menus keep working. The error goes away after a successful Retry or when another file is opened.
- Several files in the Open dialog:
  - No video, or more than one: an error Notice, nothing opens, the current session stays.
  - Exactly one video: it opens and the SRT with its base name becomes Track 1.
  - Every other file (other SRT files, unknown files) is ignored, with one warning Notice listing their names. Track 2 is loaded only through the Subtitles menu.
- Subtitle tracks (picked through Open or the Subtitles menu):
  - File not readable, or no parser in the registry recognizes it: an error Notice, and the track is not replaced; a previous track stays.
  - Zero Cues ("unparsable subtitles", per [Subtitle text encodings in the MVP](15-subtitle-text-encodings.md)): an error Notice and an inline mark on the track's row with "Change encoding" and "Unload".
  - U+FFFD ("wrong encoding suspected"): a warning Notice and an inline mark with "Change encoding".
  - "Change encoding" opens that track's Encoding item. The inline mark goes away when a new decoding removes its cause.
  - A track rebuilt from a Video state shows only the inline mark, no Notice.
- Dictionary import:
  - Each dictionary imports in full or not at all: a partial SQLite file is deleted. One dictionary's failure does not stop the others picked with it.
  - Not enough space by `estimate()`: refused before the import starts.
  - Failure (no complete `.ifo`/`.idx`/`.dict` set, a damaged file or unsupported version, storage full during the import): an error Notice, and a row "Import failed: <reason>" in the dictionary settings with "Pick files again" and "Dismiss".
  - Hunspell data that cannot be parsed: the dictionary is imported without generated forms, with a warning.
  - Cancelling an import is not an error and leaves nothing behind.
- Lookup errors:
  - A Tab whose lookup failed is dimmed like a Tab without a result and shows "Dictionary could not be read" with "Retry"; no Notice.
  - Before showing it, `core` handles a crashed Worker by restarting it once, and a lost pool owner by choosing a new owner through the Web Lock of [SQLite engine for dictionaries in the browser](12-sqlite-wasm-engine.md).
  - A damaged dictionary file is also marked on its row in the dictionary settings ("Damaged, import again").
- Start:
  - The browser is checked by detecting the APIs Quinoa needs, not by the User-Agent. When one is missing, the app does not start and shows a static page listing the supported browsers.
  - IndexedDB does not open (for example, a failed schema migration): the player works without saving, with one error Notice "Settings and progress will not be saved".
  - The dictionary pool does not open: dictionaries are unavailable, with an inline error in the dictionary settings and in the Translation pop-up; the pool is not wiped (`preserveOnInitFailure`).
- "State not saved" (a write to IndexedDB failed, per [MVP persistence model](16-mvp-persistence-model.md)):
  - The first failure gives an error Notice; further failures are only logged until a write succeeds; after that the next failure gives a Notice again.
  - QuotaExceeded is shown as "storage full".
  - The next regular write is the retry, so there is no Retry button.
- Persistent storage denied:
  - The inline warning in the dictionary settings stays while storage is not persisted, with a hint to install the app.
  - A warning Notice is shown only when the request made before an import is denied; the import goes on. A denial at start gives no Notice.
- Unexpected exceptions (an exception without a typed code, `unhandledrejection`, an error in a Worker outside its handlers):
  - Global handlers turn them into an "unexpected error" code. The full stack goes to the log.
  - One Notice "Something went wrong" with "Reload" per series of failures, as for "state not saved"; the app keeps running.
  - "Reload" saves the position first.
- Log: a `Logger` interface in `core` (code, level, parameters, cause), implemented in `platform` on the console. Nothing is sent anywhere, and there is no log view in the app. A persistent log or error reports are later implementations of `Logger`.
- Notice lifetime:
  - A warning hides itself after 6 s; the timer stops while the pointer is over it.
  - An error stays until it is closed with its × button or one of its actions is used.
  - A Notice whose cause is gone (for example, its track was unloaded) hides itself.
  - Notices never pause the video; only an engine error does. Esc does not close Notices, since it already closes the pop-up and leaves fullscreen.
- Notice placement:
  - Desktop: a stack in the top right corner of the video area.
  - Android: a full-width stack at the top; a sideways swipe closes a Notice.
  - While a Notice is shown, Track 2 moves below the stack, as Track 1 moves above the control panel, so Notices never cover clickable Words.
  - Up to 3 are visible, the newest on top. A repeat of a shown code with the same parameters is not added again. Notices work in fullscreen.
- Layers, extending [Architecture seams for requirements beyond the MVP](09-architecture-seams.md):
  - `core` keeps a code catalog as data: code to level, whether it gives a Notice, and its actions as command ids of the command catalog (Retry, Open file, Change encoding and so on).
  - Inline codes are part of the observable state of their object (Subtitle track, dictionary, Tab, engine).
  - Notices are an observable queue in `core` with the deduplication and once-per-series rules.
  - Hide timers and layout live in `ui/desktop` and `ui/mobile`, and the text in the message catalog of `ui/shared`.
- Text: one sentence about what happened, naming the object (the file, Track 1 or Track 2, the dictionary by its `bookname`), and an optional second one about what to do; actions are buttons. Browser error codes, stacks and internal names go only to the log.
- Glossary: **Notice** added to `GLOSSARY.md`.
- Input to [Testing strategy for the MVP](20-mvp-testing-strategy.md): what `canPlayType` answers and which `<video>` errors come for unsupported formats in Chromium and Safari was not checked against a source; tests have to confirm that success is detected by metadata.

