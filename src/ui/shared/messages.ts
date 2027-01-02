// The message catalog: every UI string comes from here by key, never from
// markup (UI-7). The build also imports this module in Node to write static
// text into index.html, so it imports only parts of the catalog, which import
// nothing, and keeps to erasable syntax.
import { oldFormatsMessages } from "./old-formats-messages.ts";

/** English texts by key; `{name}` stands for a parameter. */
const messages = {
  ...oldFormatsMessages,
  "app.name": "Quinoa",
  // The commands an action of a code can run, under their ids.
  "command.app.install": "Install",
  "command.app.open-file": "Open file",
  "command.app.reload": "Reload",
  "command.dict.dismiss-failed": "Dismiss",
  "command.dict.pick-again": "Pick files again",
  "command.play.retry": "Retry",
  "command.pop.retry-lookup": "Retry",
  "command.sub.open-encoding": "Change encoding",
  "command.sub.unload": "Unload",
  // The control panel.
  "panel.play": "Play",
  "panel.pause": "Pause",
  "panel.stop": "Stop",
  "panel.seek-back": "Seek back 5 s",
  "panel.seek-forward": "Seek forward 5 s",
  "panel.previous-cue": "Previous cue",
  "panel.cue-start": "Start of current cue",
  "panel.next-cue": "Next cue",
  "panel.mute": "Mute",
  "panel.unmute": "Unmute",
  "panel.volume": "Volume",
  "volume.percent": "{percent} %",
  // The button of the Speed menu and the items of the menu.
  "panel.speed": "Speed: {speed}",
  "panel.speed-menu": "Speed",
  "speed.value": "{speed}×",
  // The button of the Audio menu, which also names the menu.
  "panel.audio": "Audio",
  // What an Audio track is called.
  "audio-track.language-and-name": "{language} · {name}",
  "audio-track.number": "Audio {number}",
  // The codec and the channels of an Audio track.
  "audio-track.codec-and-channels": "{codec}, {channels}",
  "audio-track.mono": "mono",
  "audio-track.stereo": "stereo",
  "audio-track.5.1": "5.1",
  "audio-track.7.1": "7.1",
  "audio-track.channels": "{number} channels",
  "audio-track.not-supported": "{details} — not supported by the browser",
  // The button of the Subtitles menu, which also names the menu.
  "panel.subtitles": "Subtitles",
  // The rows of the two tracks in the Subtitles menu.
  "subtitles.track": "Track {number}",
  "subtitles.pick-file": "Pick file",
  "subtitles.show": "Show",
  "subtitles.smaller": "Decrease font size",
  "subtitles.larger": "Increase font size",
  "subtitles.font-size": "{percent} {unit}",
  // The font size that can be typed: the name of its shown value, the name of
  // its field and what stands beside that.
  "subtitles.font-size-value": "Font size: {size}",
  "subtitles.font-size-field": "Font size",
  "subtitles.font-size-unit": "%",
  // The Subtitle offset item of a track, whose value can be typed too.
  "subtitles.offset-value": "Subtitle offset: {offset}",
  "subtitles.offset-field": "Subtitle offset",
  "subtitles.offset-unit": "s",
  "subtitles.offset-earlier": "Decrease subtitle offset",
  "subtitles.offset-later": "Increase subtitle offset",
  "subtitles.offset-reset": "Reset offset",
  // The buttons beside the field of a typed offset, in the mobile UI only.
  "typed-value.change-sign": "Change sign",
  "typed-value.insert-colon": "Insert colon",
  // The frame rate items of a track and their lists (SUB-28), under the sides
  // of core.
  "subtitles.frame-rate.source": "Source frame rate: {fps}",
  "subtitles.frame-rate.target": "Target frame rate: {fps}",
  "subtitles.frame-rate-list.source": "Source frame rate",
  "subtitles.frame-rate-list.target": "Target frame rate",
  "subtitles.not-set": "Not set",
  // The Encoding item of a track and the list it opens.
  "subtitles.encoding": "Encoding: {encoding}",
  "subtitles.auto-chosen": "Auto ({encoding})",
  "subtitles.auto": "Auto",
  "subtitles.encoding-list": "Encoding",
  // The on-screen feedback about a change just made (SUB-37).
  "feedback.offset": "Track {track} offset {offset}",
  "feedback.frame-rate": "Track {track} frame rate {source} → {target}",
  "feedback.not-set": "not set",
  // The groups of the list, under the ids of the scripts of core (SUB-39).
  "encoding-group.unicode": "Unicode",
  "encoding-group.western-european": "Western European",
  "encoding-group.central-european": "Central European",
  "encoding-group.cyrillic": "Cyrillic",
  "encoding-group.greek": "Greek",
  "encoding-group.chinese-simplified": "Chinese Simplified",
  "encoding-group.chinese-traditional": "Chinese Traditional",
  "encoding-group.japanese": "Japanese",
  "encoding-group.korean": "Korean",
  "encoding-group.arabic": "Arabic",
  "encoding-group.baltic": "Baltic",
  "encoding-group.celtic": "Celtic",
  "encoding-group.hebrew": "Hebrew",
  "encoding-group.nordic": "Nordic",
  "encoding-group.romanian": "Romanian",
  "encoding-group.south-european": "South European",
  "encoding-group.thai": "Thai",
  "encoding-group.turkish": "Turkish",
  "encoding-group.vietnamese": "Vietnamese",
  "panel.open": "Open",
  "panel.enter-fullscreen": "Enter fullscreen",
  "panel.leave-fullscreen": "Leave fullscreen",
  "panel.position": "Playback position",
  "panel.times": "{time} / {duration}",
  // The button of the app menu, which also names the menu. Its items have the
  // names of what they open.
  "app-menu.title": "App menu",
  // The panels at the left edge of the desktop UI: the dictionary settings,
  // Settings and About.
  "side-panel.close": "Close",
  // The same three in the mobile UI, where each fills the screen (UI-9).
  "full-screen-view.back": "Back",
  // Settings: the UI choice (UI-3), whose buttons are under the choices of core.
  "settings.title": "Settings",
  "settings.ui": "Interface",
  "settings.ui.auto": "Auto",
  "settings.ui.desktop": "Desktop",
  "settings.ui.mobile": "Mobile",
  "settings.ui-note": "A new choice applies the next time Quinoa starts.",
  "about.title": "About",
  "notice.close": "Close",
  // The Translation pop-up.
  "pop-up.close": "Close",
  "pop-up.no-dictionary": "No dictionary is connected",
  "pop-up.connect-dictionary": "Connect a dictionary",
  "pop-up.none-enabled": "No dictionary is enabled",
  "pop-up.dictionary-settings": "Dictionary settings",
  "pop-up.tabs": "Dictionaries",
  "pop-up.looking-up": "Looking up…",
  "pop-up.not-found": "Not found",
  // The dictionary settings.
  "dictionaries.title": "Dictionaries",
  "dictionaries.add": "Add dictionaries",
  "dictionaries.progress": "Import progress",
  "dictionaries.cancel": "Cancel",
  // The row of an imported dictionary (DICT-25, DICT-32).
  "dictionaries.enabled": "Enabled",
  // Instead of a name that cannot be read from the damaged file (DICT-20).
  "dictionaries.unknown": "Unknown dictionary",
  "dictionaries.move-up": "Move up",
  "dictionaries.move-down": "Move down",
  "dictionaries.remove": "Remove",
  "dictionaries.confirm-remove": "Confirm remove",
  // Shorter than the Notice, since the name stands beside it (ERR-20).
  "dictionaries.without-forms": "Imported without word forms",
  // The row of a failed import, beside the name, under the reasons of core
  // (DICT-8).
  "dictionaries.import-failed.incomplete":
    "Import failed: some of the files are missing",
  "dictionaries.import-failed.damaged": "Import failed: the files are damaged",
  "dictionaries.import-failed.unsupported-version":
    "Import failed: the version is not supported",
  "dictionaries.import-failed.unreadable":
    "Import failed: a file cannot be read",
  "dictionaries.import-failed.storage-full": "Import failed: storage full",
  // What stands between the items of a list inside a text.
  "list.separator": ", ",
  // The times of the panel, as assistive technology reads them.
  "time.position": "{time} of {duration}",
  "time.position-only": "{time}, duration unknown",
  "time.unknown": "--:--",
  // A Subtitle offset; `seconds` has its sign (SUB-31).
  "time.offset": "{seconds} {unit}",
  // One sentence about what happened and, where it helps, one about what to do
  // (ERR-16), under the ids of the code catalog of core.
  "code.open.no-single-video":
    "The picked files contain no video or more than one. Pick exactly one video.",
  "code.open.files-ignored.one": "This picked file was ignored: {names}",
  "code.open.files-ignored.several": "These picked files were ignored: {names}",
  "code.open.video-cannot-open.unsupported":
    "“{file}” cannot be opened: the browser does not support its format.",
  "code.open.video-cannot-open.unreadable":
    "“{file}” cannot be opened: the file cannot be read. Check that it was not moved or deleted.",
  "code.open.state-unavailable":
    "The saved state of “{file}” could not be used. Its position and subtitles are not restored and will not be saved.",
  "code.app.unexpected-error": "Something went wrong.",
  "code.play.failed":
    "Playback of “{file}” failed. The file may be damaged or no longer readable.",
  "code.play.audio-track-failed":
    "The audio track “{track}” could not be played.",
  "code.sub.file-not-readable":
    "“{file}” cannot be loaded: the file cannot be read. Check that it was not moved or deleted.",
  "code.sub.format-not-recognized":
    "“{file}” cannot be loaded: its subtitle format is not recognized. Pick an SRT file.",
  "code.sub.too-large":
    "“{file}” cannot be loaded: it is too large for a subtitle file. Check that it is the right file.",
  "code.sub.unparsable":
    "No subtitles could be read from “{file}” in Track {track}. Check that it is an SRT file and is not damaged.",
  "code.sub.wrong-encoding":
    "“{file}” in Track {track} may have been read in the wrong encoding. If its text looks wrong, choose another one.",
  "code.sub.partly-skipped.one":
    "One broken block of “{file}” in Track {track} was skipped, at line {line}.",
  "code.sub.partly-skipped.several":
    "{count} broken blocks of “{file}” in Track {track} were skipped, the first at line {line}.",
  "code.dict.not-enough-space":
    "Not enough space to import the picked dictionaries: {needed} MB needed, {free} MB free. Free up some disk space.",
  "code.dict.import-failed.incomplete":
    "“{name}” was not imported: some of its files are missing. Pick its .ifo, .idx and .dict files together.",
  "code.dict.import-failed.damaged":
    "“{name}” was not imported: its files are damaged. Get a new copy of them.",
  "code.dict.import-failed.unsupported-version":
    "“{name}” was not imported: the version of its format is not supported. Pick a StarDict dictionary of version 2.4.2 or 3.0.0.",
  "code.dict.import-failed.unreadable":
    "“{name}” was not imported: one of its files cannot be read. Check that it was not moved or deleted.",
  "code.dict.import-failed.storage-full":
    "“{name}” was not imported: storage full. Free up some disk space.",
  "code.dict.hunspell-unusable.too-many-forms":
    "“{name}” was imported without word forms: too many forms.",
  "code.dict.hunspell-unusable.damaged":
    "“{name}” was imported without word forms: the Hunspell files are damaged.",
  "code.dict.hunspell-unusable.unreadable":
    "“{name}” was imported without word forms: the Hunspell files could not be read.",
  // These two name no dictionary: its name stands on the Tab and on the row.
  "code.dict.not-readable": "Dictionary could not be read",
  "code.dict.damaged": "Damaged, import again",
  "code.dict.unavailable":
    "Dictionaries are unavailable: their storage cannot be opened. Close other Quinoa windows, then reload the page.",
  "code.store.not-persisted":
    "The browser may delete the dictionaries and saved progress when disk space is low. Install the app to help keep them.",
  "code.store.settings-not-saved": "Settings and progress will not be saved.",
  "code.store.state-not-saved.storage-full":
    "The latest change was not saved: storage full. Free up some disk space.",
  "code.store.state-not-saved.other": "The latest change was not saved.",
  "code.build.new-version.no-video": "New version available.",
  "code.build.new-version.video-open":
    "New version available. After the reload you will have to pick the video again.",
  "code.build.close-other-windows": "Close other Quinoa windows.",
  "code.build.version": "Build version: {version}",
  // The static page shown instead of the app (ERR-13).
  "unsupported.title": "Browser not supported",
  "unsupported.reason": "This browser lacks features that Quinoa needs.",
  "unsupported.browsers-lead": "Use one of these browsers:",
  "unsupported.chrome": "Google Chrome on Linux desktop and Android",
  "unsupported.edge": "Microsoft Edge on Linux desktop and Android",
} as const;

type Messages = typeof messages;

/** The names of the parameters in a text; never when it has none. */
type ParamsIn<Text extends string> =
  Text extends `${string}{${infer Name}}${infer Rest}`
    ? Name | ParamsIn<Rest>
    : never;

/** The key of a text without parameters; a mistyped one fails the type check. */
export type MessageKey = {
  [Key in keyof Messages]: ParamsIn<Messages[Key]> extends never ? Key : never;
}[keyof Messages];

/** The key of a text that is only whole with its parameters. */
type ParametricKey = Exclude<keyof Messages, MessageKey>;

/**
 * Looks a text up and puts its parameters in, so that no caller holds the
 * catalog itself. The type check demands exactly the parameters of the text.
 */
export function t(key: MessageKey): string;
export function t<Key extends ParametricKey>(
  key: Key,
  params: Readonly<Record<ParamsIn<Messages[Key]>, string>>,
): string;
export function t(
  key: keyof Messages,
  params?: Readonly<Record<string, string>>,
): string {
  const text = messages[key];
  // One pass with a replacer function: a value may itself look like a parameter
  // or like a pattern of `replace`.
  return params
    ? text.replace(/\{(\w+)\}/g, (_token, name: string) => params[name])
    : text;
}
