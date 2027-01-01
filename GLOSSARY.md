# Quinoa

A video player for learning foreign languages: it plays video with one or two subtitle tracks whose words can be clicked to see their translation.

## Language

### Playback

**Playback session**:
One video being watched, together with its chosen Audio track, its Subtitle tracks, their Frame rate correction, Subtitle offset and style, the playback speed and the position; only one is open at a time.
_Avoid_: Player state, session

**Video fingerprint**:
What identifies a video file regardless of its name or location, so that its remembered state and history follow the file.
_Avoid_: File ID, hash, path

**Video state**:
What Quinoa remembers about one video between Playback sessions: its chosen Audio track, its Subtitle tracks with their own state, the playback speed and the position, found by its Video fingerprint.
_Avoid_: Per-file state, resume point, saved session

**Audio track**:
One of the sound recordings inside a video file, such as the original speech, a dub or a commentary; exactly one is heard at a time. "Track 1" and "Track 2" never mean an Audio track.
_Avoid_: Sound track, audio stream, dub, track (alone)

**Audio preference**:
The language and the name of the Audio track the user chose last in any video; it picks the Audio track of a video that has no choice of its own yet.
_Avoid_: Default audio, preferred language, audio language

**App settings**:
What Quinoa remembers for all videos at once, independent of any one video, apart from the Translation source list.
_Avoid_: Preferences, config, global state

**Notice**:
A short message shown over the player about something that just happened, an error or a warning; it disappears or is closed, unlike a problem shown on the Subtitle track, dictionary or Tab it belongs to.
_Avoid_: Toast, snackbar, alert, popup

**Browser tab**:
One open page of Quinoa; several can be open at once, and they share the Translation source list, the App settings and every Video state. "Another tab" and "the owner tab" mean a Browser tab, never a Tab of the Translation pop-up.
_Avoid_: Tab, instance, client

### Subtitles

**Subtitle track**:
One subtitle file shown with the video. At most two are shown at once, Track 1 and Track 2; Cue navigation follows Track 1, or Track 2 when Track 1 is absent or hidden.
_Avoid_: Subtitles, subtitle file, stream

**Cue**:
One timed entry of a subtitle track: a stretch of text shown from a start time to an end time.
_Avoid_: Subtitle line, caption, entry

**Active Cue**:
A Cue that is shown at the current playback time, after its Subtitle track's Frame rate correction and Subtitle offset; several Cues of one track can be active at once.
_Avoid_: Current subtitle, visible line

**Word**:
The smallest clickable unit of a Cue's text: a run of letters and digits, kept whole across an inner apostrophe or hyphen.
_Avoid_: Token, term

**Sentence**:
One whole sentence of a Subtitle track, gathered from neighbouring Cues when it runs across several; a Cue without sentence punctuation is a Sentence of its own.
_Avoid_: Phrase, line, cue text

**Track language**:
The language a Subtitle track's text is written in, detected when the track is loaded or corrected by the user for that track.
_Avoid_: Source language, subtitle language, locale

**Frame rate correction**:
Rescaling a Subtitle track's Cue times from the frame rate its subtitles were made for to the frame rate of the video.
_Avoid_: fps, subtitle fps, speed

**Subtitle offset**:
A shift of every Cue time of a Subtitle track, applied after Frame rate correction; a positive offset shows Cues later.
_Avoid_: delay, sync, shift

**Subtitle encoding**:
How a Subtitle track's file is read as text; chosen automatically when the track is loaded, or by the user for that track.
_Avoid_: Charset, codepage, character set

**Subtitle provider**:
An online service where subtitle files are searched for and downloaded into a Subtitle track; OpenSubtitles is one.
_Avoid_: Subtitle source, subtitle site

### Translation

**Translation source**:
One configured place a translation comes from: an imported dictionary, a Language pair of one translator, a translator site, or Auto.
_Avoid_: Provider, translator, engine

**Translation source list**:
The Translation sources in the order of their Tabs, each enabled or disabled; every Browser tab has the same one.
_Avoid_: Dictionary list, dictionary settings, registry

**Language pair**:
The language a translation is made from and the language it is made into, in that order; English to Russian and Russian to English are two Language pairs.
_Avoid_: Direction, language combination

**Language pack**:
The data that is downloaded once so that a translator can translate a Language pair on the device; a pair translated through English can need two.
_Avoid_: Model, language file, dictionary

**Auto**:
The Translation source that picks its Language pair itself: from the Track language into the language of the browser, or into the Fallback language.
_Avoid_: Default translator, automatic mode

**Fallback language**:
The language Auto translates into when the Track language is already the language of the browser.
_Avoid_: Second language, target language

**Translation pop-up**:
The panel that shows the translation of a clicked Word or of a Sentence, with one Tab per Translation source that can translate it.
_Avoid_: Popup window, tooltip, dialog

**Tab**:
The part of the Translation pop-up that shows what one Translation source returned for the Word or the Sentence.
_Avoid_: Page, section

**Headword**:
The dictionary entry's own word under which a translation was found, which may differ from the clicked Word (`ran` found under `run`).
_Avoid_: Lemma, key, entry word

**Favorite**:
A saved Word or Sentence together with the Cue it came from, the translation shown when it was saved, and the video it was found in.
_Avoid_: Bookmark, card, saved word
