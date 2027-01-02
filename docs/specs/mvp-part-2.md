# Quinoa MVP specification, part 2

This file continues [mvp.md](mvp.md) and holds sections 7 to 11. It is followed by [mvp-part-3.md](mvp-part-3.md). The three files are one specification, and the conventions of section 2 apply.

## 7. Clickable Words and Translation pop-up

### Words

- **POP-1** Word splitting MUST run in `core` over the run text of a Cue. A Word MUST be a run of letters and digits; an apostrophe or hyphen from the sets of DICT-10 between two such characters MUST NOT split it (`don't`, `mother-in-law`). Punctuation and whitespace MUST NOT be clickable. The em dash is not a hyphen.
- **POP-2** A line break inside a Cue MUST separate Words; Words hyphenated across lines MUST NOT be joined. A no-break space and the direction marks are neither letters nor digits, so they separate Words.
- **POP-3** Style runs MUST NOT split a Word; the lookup MUST get the text without tags.
- **POP-4** A Word made only of digits (`1999`) MUST NOT be clickable; a Word that mixes digits and letters (`4th`, `mp3`) MUST be clickable.
- **POP-5** Text of languages written without spaces MUST NOT be segmented in the MVP.
- **POP-20** For POP-1, letters MUST be `\p{L}` and digits `\p{N}`, so "only digits" in POP-4 means only `\p{N}`. A combining mark `\p{M}` MUST belong to the Word when it follows a Word character. ZWNJ U+200C and ZWJ U+200D between two Word characters MUST NOT split the Word.
- **POP-6** Both Subtitle tracks MUST be clickable the same way, with the same Word rules, Translation pop-up and dictionaries; clickability MUST NOT be switchable per track. There is no sentence button and no sentence translation in the MVP.

### Opening and playback

- **POP-7** A click on a Word MUST pause the video and open the Translation pop-up for it. After the pause the video MUST stand at the time of the click. The pop-up MUST open also when no dictionary has the Word.
- **POP-8** Closing the pop-up MUST resume playback only if the video was playing at the moment of the first click. A click on another Word while the pop-up is open MUST replace its content, cancel the running lookups (ARCH-17) and keep the original "was playing" state. When the user presses play or seeks while the pop-up is open, the pop-up MUST close and playback MUST NOT resume automatically. Stop counts as a seek, and playback started by a media key counts as pressing play.
- **POP-23** When the clicked Word is no longer on the screen while the pop-up is open, because its Subtitle track was hidden, unloaded, replaced or read in another encoding or because its Cue is no longer an Active Cue, the pop-up MUST close and playback MUST resume as POP-8 states. When the user's play or seek took the Word off the screen, playback MUST NOT resume (POP-8).
- **POP-24** Opening the dictionary settings from the pop-up, with its "connect a dictionary" button (POP-12) or its "Dictionary settings" button (POP-21), MUST close the pop-up and leave the video paused.
- **POP-9** In the mobile UI a tap on a Word MUST be the click; there is no long press.

### Tabs

- **POP-10** The pop-up MUST show one Tab per enabled dictionary (except as POP-27 states), named after its `bookname`, in the order of the Dictionary list (STORE-21), with no language matching. All Tabs MUST be shown; each Tab loads on its own; a Tab without a result MUST be dimmed; the pop-up MUST open on the first Tab with a result, and show "not found" on every Tab when none has one.
- **POP-11** The pop-up header MUST show the clicked Word as written in the Cue. When an article was found under a Headword that differs from the Word, the Tab MUST show that Headword above the article. When the lookup found several parts (DICT-17, DICT-18), the Tab MUST show every part that was found: the parts of the apostrophe split last part first, the parts of the hyphen split in text order.
- **POP-12** When no dictionary is imported, Words MUST stay clickable and the pop-up MUST show a message and a "connect a dictionary" button that opens the dictionary settings.
- **POP-21** When dictionaries are imported but none is enabled, Words MUST stay clickable and the pop-up MUST show the message "No dictionary is enabled" and a "Dictionary settings" button that opens the dictionary settings with the same command as the "connect a dictionary" button of POP-12 (`dict.open-settings`).
- **POP-13** A Tab whose lookup failed MUST be dimmed like a Tab without a result and show "Dictionary could not be read" with "Retry"; no Notice. A lookup in a dictionary that another tab has removed or replaced meanwhile MUST NOT end so, and the row MUST NOT be marked as damaged: the tab MUST read the Dictionary list again (STORE-23), and its Tabs MUST follow it (POP-27). When the dictionary pool is unavailable (STORE-19), the pop-up MUST show an inline error.
- **POP-26** A change that a tab makes to the Dictionary list itself MUST show in its own open pop-up at once: the Tab of a dictionary that was removed or disabled goes and its lookup is cancelled, and a dictionary that was imported or enabled gets a Tab and is looked up. A Tab that stayed only for its article after a change by another tab (POP-27) MUST NOT go with such a change; when this tab enables its dictionary again or imports it anew, that Tab MUST stand for it again, without a new lookup.
- **POP-27** When another tab changes the Dictionary list, an open pop-up MUST follow it at once, except that an article that was found stays until the pop-up closes or another Word is clicked:
  - the Tab of a dictionary that was removed or disabled MUST stay in its place when it has an article that was found, and otherwise go, with its lookup cancelled; the messages of POP-12 and POP-21 MUST show only once no Tab is left;
  - when a dictionary was replaced (DICT-31), a Tab that has an article that was found MUST stay with it and the new import MUST NOT get a second Tab; otherwise the Tab of the new import MUST take its place and look the Word up;
  - a dictionary that was added or enabled MUST get its Tab and be looked up, and a new order MUST show;
  - the open Tab MUST stay the open one when it has an article that was found, from then on also when this tab changes the list, for as long as that Tab is there.
  A click on another Word MUST open the Tabs of the Dictionary list as it is then.
  Why: an article must not vanish or change under a user who is reading it.
- **POP-28** While a Tab has the keyboard focus, Left and Right without a modifier MUST open the previous and the next Tab, around the ends, and Home and End the first and the last one; the focus MUST follow the open Tab. These keys MUST NOT run the commands that Appendix B binds to them, so the video MUST stay where it is and the pop-up open. Every other key, also Left and Right with a modifier, MUST keep its binding. The Tab key MUST reach only the open Tab.

### Article rendering

- **POP-14** Articles MUST be rendered by their StarDict type:
  - `m`, `l`, `t`, `y` as plain text, `t` styled as phonetics;
  - `h`, `g`, `x` as formatted text in a limited subset (bold, italic, colour, paragraphs, lists) with no scripts and no external loads;
  - `k`, `w`, `n` as text with markup removed;
  - `W`, `P`, `r` not shown.
  Links to other words inside an article MUST be plain, non-clickable text.

### Desktop pop-up

- **POP-15** In the desktop UI, the Word under the pointer MUST be highlighted (no hover tooltip), and the clicked Word MUST stay highlighted while the pop-up is open.
- **POP-16** The desktop pop-up MUST be a panel anchored to the clicked Word, inside the video area, with a bounded size, a scrolling article and Tabs on top: above its Cue for a Word of Track 1, below its Cue (towards the centre of the video) for a Word of Track 2. A Cue of several lines counts as a whole, so the panel never covers its text. A click on another Word, also of the other track, MUST move it to that Word.
- **POP-22** The desktop panel MUST be as wide as min(400 px, 90% of the video area width). Its height MUST fit its content, but be at most 50% of the video area height and at most the space between the Cue and the area's edge on the side where the panel opens (POP-16). The article MUST scroll, and the panel MUST shift horizontally to stay inside the area.
- **POP-17** The desktop pop-up MUST close on Esc (PLAY-16), a click outside it, and its close button. A click on a button of the control panel MUST first run the command of the button and then close the pop-up.

### Mobile pop-up

- **POP-18** In the mobile UI the pop-up MUST be a bottom sheet no taller than half the screen, with Tabs on top. While it is open, Track 1 MUST move above the sheet and stay clickable, with the clicked Word highlighted; Track 2 MUST stay at the top.
- **POP-19** The bottom sheet MUST close on a tap outside it, a swipe down, and the system Back action.
- **POP-25** The bottom sheet MUST lie at the bottom edge of the screen, over the control panel. While it is open, Track 1 MUST stand above the higher of the two.

Rationale: [Clickable subtitle behavior in the MVP](../../.scratch/mvp/issues/05-clickable-subtitles-behavior.md), [Player feature scope of the MVP](../../.scratch/mvp/issues/06-mvp-player-scope.md), [Dictionary key normalization](../../.scratch/mvp/issues/14-dictionary-key-normalization.md), [Subtitle parsing and active Cue lookup](../../.scratch/mvp/issues/25-subtitle-parsing-cue-lookup.md), [Error messages in the MVP](../../.scratch/mvp/issues/17-mvp-error-messages.md), [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Dictionary lists that stay in step between tabs](../../.scratch/mvp-impl/issues/17-dictionary-lists-in-step-between-tabs.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).

## 8. Dictionaries

### Worker and SQLite

- **DICT-1** Import and lookup MUST run in the dictionary Worker, using the official `@sqlite.org/sqlite-wasm` build directly as a library with the `opfs-sahpool` VFS, not the Worker1 or Promiser API. One pool MUST hold every dictionary, with one connection per dictionary file.
- **DICT-2** With several tabs of the app, exactly one tab's Worker MUST own the pool, chosen through a Web Lock; the other tabs MUST proxy their dictionary calls to the owner's Worker. When the owner tab closes, a new owner MUST be chosen through the same lock. Imports of different tabs MUST run one at a time. An import that another tab's Worker carries out MUST be cancelled when the tab that started it closes.
  Why: `opfs-sahpool` allows one instance per origin; a second tab fails to initialize it.
- **DICT-3** The pool MUST be initialized with `preserveOnInitFailure: true` and sized with `reserveMinimumCapacity`.
  Why: without it a failed initialization wipes every imported dictionary.

### Import

- **DICT-4** The user MUST pick a dictionary's files once; the app imports them into its own SQLite file, after which the original files are not needed. A `DictionaryImporter` per format MUST recognize its files among the picked ones and stream metadata and articles (Headwords, synonyms, content type, body) to one shared writer, which normalizes keys (DICT-10) and calls the form-generation step (DICT-21). The MVP has the StarDict importer only.
- **DICT-26** Dictionaries MUST be picked as files only, never as a folder, in both UIs, through `FileAccess` (ARCH-18). One pick MAY hold several dictionaries: a group is one `.ifo` plus the picked files whose base name, after removing one of the extensions `.ifo`, `.idx`, `.idx.gz`, `.idx.dz`, `.dict`, `.dict.dz`, `.syn`, `.syn.gz` and `.syn.dz` (DICT-5), equals the `.ifo`'s base name, ignoring case; when several files of one extension match, the one equal in case wins, otherwise the first by name in code-point order, as in OPEN-15. Files with these extensions that match no `.ifo` form a group of their own by base name. A group without `.ifo`, `.idx` or `.dict` MUST give "dictionary import failed" (reason: incomplete set). Other picked files, except the Hunspell files of DICT-30, MUST be ignored with the warning "picked files ignored" (the same code as OPEN-4).
- **DICT-5** The StarDict importer MUST read `.ifo` (UTF-8 `key=value`, with `version`, `bookname`, `wordcount` and `idxfilesize`), `.idx` with 32-bit offsets, or 64-bit offsets when `version=3.0.0` and `idxoffsetbits=64`, `.dict` or dictzip `.dict.dz`, and `.syn` when present. It MUST accept gzip or dictzip on `.idx` and `.syn`. It MUST read articles as typed fields or by a fixed `sametypesequence`, where lowercase types are `\0`-terminated and uppercase types are size-prefixed. Resources (`res/`, `res.rifo`/`.ridx`/`.rdic`) MUST NOT be imported in the MVP.
- **DICT-27** The supported `.ifo` `version` values MUST be exactly `2.4.2` and `3.0.0`, compared after trimming spaces; any other value, or a missing `version`, MUST give "unsupported version" under DICT-8.
- **DICT-6** Each dictionary MUST be one SQLite file with a `meta` table (the `.ifo`, the `KeyNormalizer` version and, for a dictionary that was imported without generated forms because of DICT-24 or DICT-29, the reason), an `article` table (one row per `.idx` entry: the Headword as written in the dictionary, the decompressed body and the original StarDict type) and a `term` table (key, secondary key, article id, kind: Headword, `.syn` synonym or generated form) as a `WITHOUT ROWID` table keyed by `(key, article_id)`.
  Why: the key is normalized, while DICT-15 and POP-11 need the Headword as written.
- **DICT-7** An import MUST write in one transaction with the journal off and `synchronous=OFF`, building indexes after the inserts, and only then mark the file as complete in a transaction of its own; a file without the mark is the rest of an interrupted import and MUST be deleted when the pool opens. It MUST report progress and be cancellable (ARCH-23); a cancelled import MUST leave nothing behind and is not an error.
- **DICT-8** Each dictionary MUST be imported in full or not at all: on failure the partial SQLite file MUST be deleted. One dictionary's failure MUST NOT stop the others picked with it. Failures (no complete `.ifo`/`.idx`/`.dict` set, a damaged file, an unsupported version, a file that can no longer be read, storage full during the import) MUST give the error "dictionary import failed": an error Notice, and a row "Import failed: <reason>" in the dictionary settings with "Pick files again" and "Dismiss".
- **DICT-9** Before an import, `core` MUST check the free space through `StorageQuota.estimate()` (ARCH-19); when there is not enough space, the import MUST be refused before it starts with the error "not enough space".
- **DICT-28** For DICT-9, enough space MUST mean that the quota minus the usage from `StorageQuota.estimate()` is at least 5 times the sum of `PickedFile.size` of all dictionary files of the pick and of the Hunspell pair that applies to them (DICT-30), which counts once. The factor MUST be a `core` constant, to be checked against the QA-19 measurements. When there is not enough space, the whole pick MUST be refused before any import starts (ERR-20).
- **DICT-31** Importing a dictionary that is already imported (the same `bookname`, `wordcount` and `idxfilesize` in `.ifo`) MUST import into a new file and, only after success, replace the old dictionary, keeping its enablement and Tab place; on failure the old dictionary MUST stay untouched. "Pick files again" of a damaged dictionary (DICT-20) MUST work the same way. When two tabs import the same dictionary, the later import MUST stay, with the enablement and the Tab place of the earlier one.
- **DICT-33** An import that waits or runs MUST be listed in the dictionary settings of every tab, also of one that is opened meanwhile, with its progress and with "Cancel", which MUST work in each. When the import is cancelled or fails, or when the tab that started it closes, its row MUST go in every other tab; the row and the Notice of a failed import (DICT-8) MUST be shown only in the tab that started it.

### Key normalization

- **DICT-10** `KeyNormalizer` (in `core`, version 1) MUST compute the primary key of a text in this order:
  1. map the apostrophe variants `` ’ ‘ ʼ ´ ` ′ ＇ `` to `'` and the hyphen variants `‐ ‑ ‒ – − ﹣ －` to `-`, and remove the soft hyphen U+00AD;
  2. NFKC;
  3. full Unicode case folding (CaseFolding.txt statuses C and F, without the Turkish T mappings), then NFC;
  4. remove periods, and punctuation at either edge; spaces and parentheses stay.
  Why: step 1 comes before NFKC, which turns `´` into a space and a combining acute; `toLowerCase()` cannot make `ß` match `ss`.
- **DICT-11** The secondary key MUST be the primary key with combining marks removed (NFD, remove `\p{M}`, NFC).
- **DICT-12** The same function MUST be used for Headwords, `.syn` synonyms, generated forms and their bases, and the clicked Word. It MUST NOT depend on a language.
- **DICT-13** The `KeyNormalizer` version MUST be stored in the dictionary's `meta`. A dictionary whose version differs from the app's MUST be imported again before it is used.

### Lookup order

- **DICT-14** Each enabled dictionary (each Tab) MUST be searched with the steps DICT-15 to DICT-18 in order, stopping at the first step that finds anything.
- **DICT-15** Step 1, primary key. Results within the Tab MUST be ordered: a Headword identical to the Word including case, then other Headwords, then `.syn` synonyms, then generated forms.
- **DICT-16** Step 2, secondary key: when the primary key misses, the lookup MUST try the secondary key (DICT-11).
- **DICT-17** Step 3, apostrophe split: when the Word has an apostrophe, it MUST be cut at apostrophes, and every part of 2 or more letters MUST be looked up as a Word in its own right through all steps; every part found is shown, last part first (POP-11). Headwords that contain an apostrophe (`o'clock`, `don't`) are found at step 1 and never split.
- **DICT-18** Step 4, hyphen split: when the Word has a hyphen, the key with hyphens removed (`e-mail` to `email`) MUST be tried; when it finds anything, the Tab MUST show only that and the step stops, otherwise every part of 2 or more letters MUST be looked up and every part found MUST be shown in text order (POP-11).
- **DICT-19** The MVP MUST NOT add a lookup step for irregular forms or closed compounds: such a Word is found only when the dictionary has it as a Headword or `.syn` synonym, otherwise the Tab shows "not found" (POP-10). Case-variant lookup and per-language suffix stripping MUST NOT be added.
- **DICT-20** When the Worker crashes during a lookup, `core` MUST restart it once before reporting the error of POP-13; when the pool owner is lost, `core` MUST choose a new owner (DICT-2) before reporting it. An import that the loss of the owner has ended MUST be started again from the beginning on the new owner, once and without a message; its progress MUST NOT go back. A damaged dictionary file found during lookup MUST also be marked on its row in the dictionary settings of every tab ("Damaged, import again"), until a replacement has succeeded (DICT-31). A dictionary whose file is already damaged at the start MUST get a row "Damaged, import again" with "Pick files again" and "Remove", and no Tab; "Unknown dictionary" MUST stand for a name that cannot be read.

### Inflected forms

- **DICT-21** The form-generation step MUST expand a Hunspell `.aff`/`.dic` pair into form and base pairs in the dictionary Worker, with Quinoa's own TypeScript affix expander built from the rule engine of `hunspell-reader` without its Node imports. It MUST support `FLAG UTF-8`, `CIRCUMFIX`, `FULLSTRIP` and `COMPLEXPREFIXES`.
- **DICT-22** A form row MUST be written only when the base's primary key equals the primary key of a Headword of the same dictionary; it MUST point to all of that Headword's articles and carry the secondary key too. A `.dic` entry whose base is no such Headword MUST be skipped without being expanded. The number of forms per entry MUST be capped, and expansion MUST be skipped for dictionaries where it explodes.
- **DICT-29** At most 500 forms MUST be kept per `.dic` entry; extra ones MUST be dropped in generation order. Expansion explodes when the number of generated pairs exceeds 100 times the number of `.dic` entries processed, checked continuously after the first 1,000 entries. Only the forms that are kept count as pairs, not the base itself, and an entry that DICT-22 skips counts neither as processed nor with any pairs. When it explodes, expansion MUST stop, the form rows already written MUST be removed, and the dictionary MUST be imported without generated forms with the warning "hunspell data unusable" (reason: too many forms). 500, 100 and 1,000 MUST be `core` constants.
  Why: Hungarian measured about 1,060 forms per entry, Turkish about 81.
- **DICT-23** Hunspell data MUST NOT be bundled with the app; the user supplies the `.aff`/`.dic` pair. Downloading it on demand from another origin is excluded by BUILD-6.
- **DICT-30** Hunspell data MUST be supplied in the same pick as the dictionary files. `.aff` and `.dic` files MUST pair by base name, ignoring case, the one equal in case winning as in OPEN-15, and exactly one complete pair MUST apply to every dictionary of that pick. Several pairs or an incomplete pair MUST NOT be applied and MUST be listed in "picked files ignored", and the dictionaries MUST be imported without forms. A `.aff` or `.dic` file left over beside exactly one complete pair MUST be listed there too, while the pair applies; so MUST all Hunspell files of a pick without a dictionary. Forms can be added later by importing the dictionary again (DICT-31).
- **DICT-24** Hunspell data that cannot be parsed, or whose files can no longer be read, MUST NOT stop the import: the dictionary MUST be imported without generated forms, with the warning "hunspell data unusable" (reason: damaged, or unreadable).

### Enablement and Tab order

- **DICT-25** The dictionary settings MUST list each imported dictionary, let the user enable or disable it, set its place in the Tab order (STORE-21) and remove it (DICT-32). Every enabled dictionary is searched; a disabled one is not.
- **DICT-32** Each dictionary row in the dictionary settings MUST have a "Remove" action with its confirmation inside the row: the button turns into "Confirm remove", with no modal dialog (ERR-3). Removing MUST delete the dictionary's SQLite file and its entry in the Dictionary list, cancel its running lookups, and make its Tab disappear (in other tabs as POP-27 states). When the file cannot be deleted, the row MUST come back at once in its place, beside the error Notice of ERR-14. The other tabs MUST hear of a removal only once it has succeeded.

Rationale: [StarDict format, parsers, and a fast lookup representation](../../.scratch/mvp/issues/04-stardict-format.md), [SQLite engine for dictionaries in the browser](../../.scratch/mvp/issues/12-sqlite-wasm-engine.md), [Inflected forms and Hunspell data in the browser](../../.scratch/mvp/issues/13-inflected-forms-hunspell.md), [Dictionary key normalization](../../.scratch/mvp/issues/14-dictionary-key-normalization.md), [Irregular forms and compounds in the MVP](../../.scratch/mvp/issues/21-irregular-forms-compounds.md), [Error messages in the MVP](../../.scratch/mvp/issues/17-mvp-error-messages.md), [Clickable subtitle behavior in the MVP](../../.scratch/mvp/issues/05-clickable-subtitles-behavior.md), [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Stack choice: PWA or Kotlin Multiplatform](../../.scratch/mvp/issues/08-stack-choice.md), [Dictionary lists that stay in step between tabs](../../.scratch/mvp-impl/issues/17-dictionary-lists-in-step-between-tabs.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).

## 9. Persistence

### Records

- **STORE-1** App records MUST live in IndexedDB behind repository interfaces in `core`; imported dictionaries MUST be SQLite files in OPFS, opened only from the dictionary Worker (DICT-1). Every record MUST carry a schema version, with migrations from the first release.
- **STORE-2** App settings MUST be one record holding: the volume (desktop UI only) and mute; the UI choice (auto, desktop or mobile, auto by default, UI-2); and the default font size of Track 1 and of Track 2, which is the size last chosen for that track and applies to a track of a video that has no Video state; and the Audio preference, which only a choice of the user changes and which is missing until the first one; and that the question about the Decoder (UI-14) has been answered, missing until it is.
- **STORE-3** A Video state MUST be one record per Video fingerprint (OPEN-8) holding the playback speed, the position, each loaded Subtitle track (STORE-4) and, once the user has chosen one, the Audio track. A video MUST open with the first of these Audio tracks that it has and the browser can play: the one in the Video state; the one with the language and the name of the Audio preference; the one of that language that the file marks as default; the first one of that language; the one that the file marks as default; the first one in the file.
- **STORE-4** For each loaded Subtitle track a Video state MUST hold: the original SRT bytes and file name, its place (Track 1 or Track 2), its Frame rate correction, Subtitle offset, font size, manually chosen Subtitle encoding if any, and whether it is shown.
- **STORE-5** Every IndexedDB record MUST have a stable UUID from `IdGenerator`, a modification time from `Clock`, and a tombstone instead of a hard delete. Repositories MUST be able to return changes after a cursor and accept external changes.
- **STORE-21** The Dictionary list MUST be one record of its own, apart from the App settings, holding for each imported dictionary, in the order of the Tabs, whether it is enabled and whether a lookup has found it damaged (DICT-20). An imported dictionary without an entry MUST come last and be enabled; an entry whose dictionary is not in the pool MUST give no row and no Tab. The record comes before the first release, so it MUST NOT bring a migration, and the schema version MUST stay 1.

### Restoring

- **STORE-6** A video that has a Video state MUST open paused at the remembered position, without a question; when its last Playback session reached `ended` from the engine, it MUST open at 0. There is no threshold before the end.
- **STORE-7** Remembered tracks MUST be rebuilt from the stored bytes, decoded with the manual Subtitle encoding when one was chosen, and parsed again (SUB-11); a remembered track never needs its file.
- **STORE-8** A track rebuilt from a Video state MUST show its problems only as inline marks, with no Notice.
- **STORE-9** An SRT picked together with the video (OPEN-3) MUST replace the remembered Track 1 with its state reset (SUB-13), unless its bytes equal the remembered track's bytes, in which case the remembered track and its state stay. A remembered Track 2 MUST stay when no file is picked for it.

### Writing

- **STORE-10** App settings, the Dictionary list and a track's state MUST be written at once on every change; loading and unloading a track count as changes. Unloading a track MUST remove it and its bytes from the Video state. A change of the Dictionary list MAY be lost when the page is left before the storage has answered the read that STORE-22 demands.
- **STORE-11** The position MUST be written every 5 s during playback, scheduled through `Clock.after` and rescheduled after each write, and on pause, seek, Stop, closing the Playback session, `visibilitychange` to `hidden` and `beforeunload`, which MUST NOT ask the user anything.
  Why: a closed or killed tab can end without running a closing write. A reload hides the page only when it is being destroyed, so a write begun then can be lost; `beforeunload` comes earlier, but not every page that ends gets it.
- **STORE-12** Each Playback session MUST write the whole Video state record, and the last writer MUST win; an open session MUST NOT pick up another tab's changes. App settings MUST work the same way; the Dictionary list MUST follow STORE-22 and STORE-23 instead.
- **STORE-22** Every change of the Dictionary list MUST read and write its record in one IndexedDB transaction, and MUST be applied to the list as it is stored then, never to the copy of the tab. When tabs change it at the same time, the removal of a dictionary MUST win over every other change of that dictionary, and of two changes of the same thing the later one MUST stay.
  Why: a tab that writes its old copy brings back what another tab has removed.
- **STORE-23** A tab that has changed the Dictionary list MUST tell the other tabs that it has changed (ARCH-25), and they MUST then read it again; a tab MUST also read it again when it becomes visible. Every tab MUST so show the same dictionaries in its dictionary settings and the same Tabs in its Translation pop-up (an open one as POP-27 states) without a reload, and MUST NOT show a Notice about a change that another tab has made. Reading the list again MUST NOT write anything; what an interrupted operation has left MUST be repaired only at the start of a tab.
  Why: the browser can deliver a message late to a tab that it has frozen.
- **STORE-13** Video states MUST NOT be removed in the MVP. A later removal MUST delete the bytes and turn the record into a tombstone.

### Files

- **STORE-14** The MVP MUST NOT store file handles. Desktop Chromium MUST implement `FileAccess` with File System Access; Android MUST use the always-re-pick implementation on `<input type=file multiple>`. A Video state MUST be found only by the Video fingerprint of the picked file.
- **STORE-20** The `<input>` implementation of STORE-14 MUST be used when the platform is Android or when `showOpenFilePicker` is missing, whichever UI is shown.

### Failures

- **STORE-15** When a write to IndexedDB fails, the error "state not saved" MUST be reported; the first failure gives an error Notice, further failures are only logged until a write succeeds, and after that the next failure gives a Notice again (ERR-9). A `QuotaExceededError` MUST be shown as "storage full". The next regular write is the retry; there is no Retry action.
- **STORE-16** When IndexedDB does not open (for example, a failed schema migration) or the App settings cannot be read, or when the Dictionary list cannot be read at the start, the player MUST work without saving and show one error Notice "Settings and progress will not be saved".
- **STORE-24** A change of the Dictionary list that cannot be saved (STORE-15, STORE-16) MUST hold in its own tab only, until a reload. A change whose write has failed MUST be tried again with the next write of the list. The tab MUST still take over the changes of the other tabs as far as it can read them, with its own unsaved changes on top; when it cannot read the list again, it MUST keep the one it has.

### Persistent storage

- **STORE-17** `core` MUST request persistent storage through `StorageQuota.persist()` (ARCH-19) before the first dictionary import, at every start until storage is persisted, and after `appinstalled` (BUILD-20).
- **STORE-18** While storage is not persisted, the dictionary settings MUST show the inline warning "storage not persisted" that the data can be deleted, with a hint to install the app and the Install button (BUILD-19). A warning Notice MUST be shown only when the request made before an import is denied, and the import goes on. A denial at start MUST NOT give a Notice.
- **STORE-19** When the dictionary pool does not open, dictionaries MUST be unavailable, with the inline error "dictionaries unavailable" in the dictionary settings and in the Translation pop-up, and the pool MUST NOT be wiped (DICT-3).

Rationale: [MVP persistence model](../../.scratch/mvp/issues/16-mvp-persistence-model.md), [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Error messages in the MVP](../../.scratch/mvp/issues/17-mvp-error-messages.md), [Globals allowed in core](../../.scratch/mvp/issues/23-core-allowed-globals.md), [SQLite engine for dictionaries in the browser](../../.scratch/mvp/issues/12-sqlite-wasm-engine.md), [Dictionary lists that stay in step between tabs](../../.scratch/mvp-impl/issues/17-dictionary-lists-in-step-between-tabs.md), [ADR 0002](../adr/0002-own-domain-origin.md), [ADR 0003](../adr/0003-dictionary-list-merged-between-tabs.md).

## 10. Errors and Notices

### Codes and levels

- **ERR-1** Every error, warning and log-only event MUST be a typed code in `core` with a level: error (the action failed or its result is unusable), warning (the action was done but its result can be wrong), or log-only (never shown). The on-screen feedback of SUB-37 is a separate channel: it is not a Notice and has no level.
- **ERR-2** `core` MUST keep a code catalog as data: for each code its level, whether it gives a Notice, its inline surface, and its actions as command ids of the command catalog (UI-8). Appendix A lists the MVP codes.
- **ERR-18** A code identifier MUST be a string `<area>.<kebab-name>`, where the area is one of `open`, `play`, `sub`, `dict`, `store`, `app` and `build`. Identifiers MUST be stable and never reused. The quoted labels in this specification only name the codes; Appendix A gives both.

### Surfaces

- **ERR-3** A code MUST be shown inline, a Notice, or both, as Appendix A states. There MUST be no modal dialogs.
- **ERR-4** An inline code MUST be part of the observable state of its object (Subtitle track, dictionary, Tab, engine) and MUST be shown at that object for as long as the object is in that state: the track's row in the Subtitles menu, the dictionary's row in the dictionary settings, a Tab, or the video area. An inline mark MUST go away when its cause is removed.
- **ERR-5** Notices MUST be an observable queue in `core`. A repeat of a shown code with the same parameters MUST NOT be added again. At most 3 Notices MUST be visible, the newest on top.
- **ERR-6** A warning Notice MUST hide itself after 6 s, except "close other windows", "new version available" and "sound needs the decoder", which are the only warnings that do not hide after 6 s (ERR-20, PLAY-30); the timer MUST stop while the pointer is over it. An error Notice MUST stay until it is closed with its × button or one of its actions is used. A Notice whose cause is gone (for example, its track was unloaded) MUST hide itself. The hide timer and the running of a Notice's action MUST live in `ui/shared`; the layout and the input that stops the timer MUST live in `ui/desktop` and `ui/mobile`. Closing a Notice MUST be a call to the queue of ERR-5 and not a command of the command catalog (UI-8), because a completed command ends the series of ERR-21, and a warning that hides itself must not.
- **ERR-7** Notices MUST NOT pause the video; only an engine error does (PLAY-19).
- **ERR-8** In the desktop UI Notices MUST be a stack in the top right corner of the video area. In the mobile UI they MUST be a full-width stack at the top, and a sideways swipe MUST close a Notice. While a Notice is shown, Track 2 MUST move below the stack, so Notices never cover clickable Words. In both UIs the open Subtitles menu MUST stay below the stack too and scroll what does not fit, so it never covers the buttons of a Notice; only in a window that leaves it less than 8rem of height MUST it keep that height, as far as there is room above the control panel, and it may then cover the stack. In the mobile UI the same MUST hold for the open Speed menu and the open Audio menu.
- **ERR-9** For codes with the once-per-series rule ("state not saved", "unexpected error"), the queue MUST show a Notice for the first failure, only log further failures until the operation succeeds again, and then show a Notice for the next failure.

### Subtitle track codes

- **ERR-10** "unparsable subtitles" (SUB-14) MUST give an error Notice and an inline mark on the track's row with "Change encoding" and "Unload".
- **ERR-11** "wrong encoding suspected" (SUB-7) and "subtitles partly skipped" (SUB-18) MUST each give a warning Notice and an inline mark on the track's row with "Change encoding".
- **ERR-12** "Change encoding" MUST open that track's Encoding item (SUB-5).

### Start and unexpected failures

- **ERR-13** At start, the browser MUST be checked by detecting the APIs Quinoa needs, not by the User-Agent. When one is missing, the app MUST NOT start and MUST show a static page listing the supported browsers.
- **ERR-19** At start the app MUST NOT start (static page of ERR-13) when any of these is missing: `WebAssembly`; `Worker`; OPFS (`navigator.storage.getDirectory`) with `createSyncAccessHandle` on file handles; `navigator.locks`; `BroadcastChannel`; `indexedDB`; `crypto.subtle.digest` and `crypto.randomUUID`; `navigator.storage.estimate` and `navigator.storage.persist`; `TextDecoder` accepting a legacy label such as `windows-1251`; `navigator.serviceWorker`. A missing `showOpenFilePicker` (the `<input>` implementation of STORE-14 is used), a missing Fullscreen API (the fullscreen control is hidden) and a missing `beforeinstallprompt` (BUILD-19) MUST NOT block start. A missing `MediaSource`, WebCodecs or Cache API MUST NOT block it either: only what needs them is refused (OPEN-18). A test MUST check that every check passes in Chrome; the exact detection expressions are confirmed by that test.
- **ERR-14** Global handlers MUST turn an exception without a typed code, an `unhandledrejection` and an error in a Worker outside its handlers into the code "unexpected error", with the full stack in the log. It MUST give one error Notice "Something went wrong" with "Reload" per series (ERR-9), and the app MUST keep running. Once a reload of the page has begun, the error MUST only be logged.
- **ERR-15** "Reload" of ERR-14 MUST save the position before reloading, and MUST wait for that write for at most 1 s by `Clock`. When a new version waits, the reload MUST then wait for its takeover (BUILD-13) for at most 3 s by `Clock`; otherwise it MUST follow at once.
  Why: a write that hangs would otherwise keep the user from reloading.
- **ERR-21** An "unexpected error" has no operation of its own, so its series (ERR-9) MUST end when a command of the command catalog (UI-8), run after the failure, completes without an exception.

### Text and log

- **ERR-16** The text of a code MUST be one sentence about what happened, naming the object (the file, Track 1 or Track 2, the dictionary by its `bookname`), and, when useful, a second sentence about what to do; actions MUST be buttons. Browser error codes, stacks and internal names MUST go only to the log.
- **ERR-17** Every code, shown or not, MUST be logged through `Logger` with its code, level, parameters and cause. The MVP `Logger` MUST write to the console only and MUST NOT send anything anywhere; there is no log view in the app.
- **ERR-20** Five codes MUST have these levels and surfaces:
  - "video state unavailable" (OPEN-12): warning; a Notice that hides after 6 s; no inline surface; no actions;
  - "not enough space" (DICT-9, DICT-28): error; a Notice naming the needed and the free space in MB; no inline surface, because no row exists yet; no actions; the whole pick is refused;
  - "hunspell data unusable" (DICT-24, DICT-29): warning; a Notice naming the dictionary and the reason; and an inline note "Imported without word forms" on the dictionary's row until the dictionary is imported again;
  - "close other windows" (BUILD-16): warning without auto-hide; a Notice that hides itself once `opened` is reported;
  - "new version available" (BUILD-12): warning without auto-hide; a Notice with Reload.

Rationale: [Error messages in the MVP](../../.scratch/mvp/issues/17-mvp-error-messages.md), [Globals allowed in core](../../.scratch/mvp/issues/23-core-allowed-globals.md), [Subtitle text encodings in the MVP](../../.scratch/mvp/issues/15-subtitle-text-encodings.md), [Subtitle parsing and active Cue lookup](../../.scratch/mvp/issues/25-subtitle-parsing-cue-lookup.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).

## 11. UI

- **UI-1** The app MUST have two UIs, desktop (mouse and keyboard, `ui/desktop`) and mobile (touch, `ui/mobile`), with their own screens and input over the same `core` and `ui/shared`. Both MUST ship in one build on one origin, and each UI MUST be loaded by a dynamic import.
- **UI-2** At startup the composition root MUST pick the mobile UI when the primary pointer is coarse (`pointer: coarse`) and the desktop UI otherwise, unless the UI choice of the App settings (STORE-2) is desktop or mobile. It MUST wait for the App settings for at most 1 s by `Clock`; when they have not been read by then, or cannot be read, it MUST pick as for auto.
  Why: a database that does not open would otherwise leave the user with an empty page.
- **UI-3** The settings MUST offer the UI choice Auto, Desktop and Mobile. A new choice MUST apply at the next start, and the settings MUST say so.
- **UI-4** The About view MUST show the build version (BUILD-23), the sentence "This software uses libraries from the FFmpeg project under the LGPLv2.1" and links to the third-party notices, the text of LGPL 2.1 and the source of the Decoder (BUILD-24); the items of the app menu are those of UI-9.
- **UI-9** In both UIs the control panel MUST have an Open button, and the empty video area an "Open file" button. In both UIs the control panel, and a corner of the empty video area, MUST have an app menu button; the app menu MUST have the items Open file, Dictionaries (the dictionary settings), Settings (UI-3, UI-13), Install (BUILD-19) and About (UI-4). The dictionary settings, Settings and About MUST each be a panel over the video, at its left edge, in the desktop UI and a full-screen view with Back in the mobile UI; opening them MUST NOT pause the video or close the Playback session. At most one of the app menu, the dictionary settings, Settings and About MUST be open at a time: opening one closes the other. The app menu MUST also close when one of its items is chosen and with a click or tap outside it, and it MUST go together with the control panel and not come back with it.
- **UI-5** Both UIs MUST bind panel buttons and keys to commands by command id (UI-8); a click or tap on a Word is handled by the subtitle layer, not by a binding.
- **UI-6** Bindings MUST be data: one table from input event to command id for the desktop UI and one for the mobile UI, resolved in `ui/desktop` and `ui/mobile`. In the MVP the tables are the fixed defaults of Appendix B and MUST NOT be editable or persisted.
- **UI-7** Every UI string MUST come from a message catalog in `ui/shared`, by key with parameters, never from markup. The MVP MUST ship English only, with no language switch.
- **UI-8** `core` MUST define a catalog of commands with ids (Appendix B); panel buttons, keys and the actions of codes MUST invoke commands by id.
- **UI-10** Command ids MUST use the same format as code identifiers, `<area>.<kebab-name>`, with areas such as `play`, `cue`, `sub`, `pop`, `dict` and `app`. A command that acts on a track or takes a step MUST get its arguments from the binding table (for example Z calls `sub.offset-step` with `{track: 1, ms: -100}`). Appendix B lists the ids and arguments.
- **UI-11** The visual design MUST be:
  - a dark theme only;
  - the manifest `theme_color` and `background_color` both `#000000` (these are not among the values frozen by BUILD-17);
  - the UI font `system-ui, sans-serif`;
  - UI text contrast at least WCAG 2.2 level AA;
  - touch targets in the mobile UI at least 48×48 CSS px, except the Words of the subtitles, whose size follows the font size of their Subtitle track;
  - icons bundled with the app (BUILD-6).
  Everything else in the visual design SHOULD be chosen by the implementer.
- **UI-12** In the mobile UI the system Back action MUST close what is open on top: an open list or menu of the control panel, the bottom sheet (`pop.close`), or the app menu, the dictionary settings, Settings or About (`app.close-panel`). It MUST use `CloseWatcher`; without that API Back MUST act as the browser defines and the other ways to close MUST still work. In fullscreen the browser MAY use Back to leave fullscreen first.
- **UI-13** On a device that can convert, Settings MUST also show the Decoder: its state (not downloaded, downloading, downloaded) and one button, "Download" or "Remove". A device that cannot convert MUST have none of it.
- **UI-14** While the Decoder is absent, on a device that can convert, the empty video area MUST ask the user to download it, with "Download" and "Not now" and no modal dialog (ERR-3). Once answered, by either button or by any other download, it MUST NOT be asked again; while the App settings cannot be read or saved it MUST NOT be asked. While the Decoder downloads, the empty video area MUST say so. Why a video did not open goes before the question.

Rationale: [Architecture seams for requirements beyond the MVP](../../.scratch/mvp/issues/09-architecture-seams.md), [Player feature scope of the MVP](../../.scratch/mvp/issues/06-mvp-player-scope.md), [MVP persistence model](../../.scratch/mvp/issues/16-mvp-persistence-model.md), [Build, hosting and installation of the PWA](../../.scratch/mvp/issues/18-build-hosting-installation.md), [Open questions of the MVP specification](../../.scratch/mvp/issues/27-mvp-spec-open-questions.md).
