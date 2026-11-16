# Quinoa

A video player for learning foreign languages: it plays video with one or two subtitle tracks whose words can be clicked to see their translation.

## Language

### Subtitles

**Subtitle track**:
One subtitle file shown with the video. At most two are shown at once, Track 1 and Track 2; Cue navigation follows Track 1, or Track 2 when Track 1 is absent or hidden.
_Avoid_: Subtitles, subtitle file, stream

**Cue**:
One timed entry of a subtitle track: a stretch of text shown from a start time to an end time.
_Avoid_: Subtitle line, caption, entry

**Word**:
The smallest clickable unit of a Cue's text: a run of letters and digits, kept whole across an inner apostrophe or hyphen.
_Avoid_: Token, term

**Frame rate correction**:
Rescaling a Subtitle track's Cue times from the frame rate its subtitles were made for to the frame rate of the video.
_Avoid_: fps, subtitle fps, speed

**Subtitle offset**:
A shift of every Cue time of a Subtitle track, applied after Frame rate correction; a positive offset shows Cues later.
_Avoid_: delay, sync, shift

### Translation

**Translation source**:
One configured place a translation comes from; each StarDict dictionary the user connects is its own Translation source.
_Avoid_: Provider, translator, engine

**Translation pop-up**:
The panel that opens when a Word is clicked and shows its translation, with one Tab per Translation source.
_Avoid_: Popup window, tooltip, dialog

**Tab**:
The part of the Translation pop-up that shows what one Translation source returned for the clicked Word.
_Avoid_: Page, section

**Headword**:
The dictionary entry's own word under which a translation was found, which may differ from the clicked Word (`ran` found under `run`).
_Avoid_: Lemma, key, entry word
