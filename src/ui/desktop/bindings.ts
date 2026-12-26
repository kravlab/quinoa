// The binding table of the desktop UI: which input runs which command, as data
// with fixed defaults (UI-5, UI-6, Appendix B).
import type {
  CommandCall,
  CommandId,
  TrackCommandId,
} from "../../core/commands.ts";
import { VOLUME_STEP } from "../../core/sound.ts";
import type { Speed } from "../../core/speed.ts";
import type { Encoding } from "../../core/subtitles/encodings.ts";
import type {
  FrameRate,
  FrameRateSide,
} from "../../core/subtitles/frame-rate.ts";
import { OFFSET_STEP_MS } from "../../core/subtitles/timing.ts";
import type { TrackNumber } from "../../core/subtitles/track-number.ts";

/** The commands of the buttons that always run the same one. */
export const BUTTONS = {
  openFile: { id: "app.open-file" },
  playPause: { id: "play.toggle" },
  stop: { id: "play.stop" },
  seekBack: { id: "play.seek-step", args: { ms: -5_000 } },
  seekForward: { id: "play.seek-step", args: { ms: 5_000 } },
  previousCue: { id: "cue.previous" },
  nextCue: { id: "cue.next" },
  cueStart: { id: "cue.start-of-current" },
  mute: { id: "play.toggle-mute" },
  fullscreen: { id: "play.toggle-fullscreen" },
  closePopUp: { id: "pop.close" },
  dictionarySettings: { id: "dict.open-settings" },
  addDictionaries: { id: "dict.import" },
  closePanel: { id: "app.close-panel" },
} as const satisfies Readonly<Record<string, CommandCall>>;

/** The command of the time slider, which gives the time it is set to. */
export const seekCommand = (ms: number): CommandCall => ({
  id: "play.seek-to",
  args: { ms },
});

/** The command of the volume slider, which gives the volume it is set to. */
export const volumeCommand = (volume: number): CommandCall => ({
  id: "play.set-volume",
  args: { volume },
});

/** The command of an item of the Speed menu, which gives its speed. */
export const speedCommand = (speed: Speed): CommandCall => ({
  id: "play.set-speed",
  args: { speed },
});

/**
 * The command of an item of a track in the Subtitles menu, or of a key, that
 * needs no more than the track it acts on.
 */
export const trackCommand = (
  id: TrackCommandId,
  track: TrackNumber,
): CommandCall => ({ id, args: { track } });

/** The command of a font size button of a track, which gives the size it sets. */
export const fontSizeCommand = (
  track: TrackNumber,
  percent: number,
): CommandCall => ({ id: "sub.set-font-size", args: { track, percent } });

/** The command of an item of the Encoding list of a track. */
export const encodingCommand = (
  track: TrackNumber,
  encoding: Encoding | "auto",
): CommandCall => ({ id: "sub.set-encoding", args: { track, encoding } });

/** Which way a step of the Subtitle offset moves the Cues in time. */
export type OffsetDirection = "earlier" | "later";

/** What one step of a button or a key adds to the Subtitle offset. */
const OFFSET_STEPS_MS: Readonly<Record<OffsetDirection, number>> = {
  earlier: -OFFSET_STEP_MS,
  later: OFFSET_STEP_MS,
};

/** The command of a button or a key that shifts the Subtitle offset of a track. */
export const offsetStepCommand = (
  track: TrackNumber,
  direction: OffsetDirection,
): CommandCall => ({
  id: "sub.offset-step",
  args: { track, ms: OFFSET_STEPS_MS[direction] },
});

/** The command of an item of a frame rate list of a track; null is "Not set". */
export const frameRateCommand = (
  track: TrackNumber,
  side: FrameRateSide,
  fps: FrameRate | null,
): CommandCall => ({ id: "sub.set-frame-rate", args: { track, side, fps } });

/** The command of the Cancel button on the row of a dictionary. */
export const cancelImportCommand = (dictionary: string): CommandCall => ({
  id: "dict.cancel-import",
  args: { dictionary },
});

/** The command of the Enabled button on the row of a dictionary. */
export const setEnabledCommand = (
  dictionary: string,
  enabled: boolean,
): CommandCall => ({ id: "dict.set-enabled", args: { dictionary, enabled } });

/**
 * The command of a move button on the row of a dictionary, which gives the place it
 * moves to, counted from 0 among the imported dictionaries.
 */
export const moveCommand = (
  dictionary: string,
  place: number,
): CommandCall => ({ id: "dict.move", args: { dictionary, place } });

/** The command of the Confirm remove button on the row of a dictionary. */
export const removeCommand = (dictionary: string): CommandCall => ({
  id: "dict.remove",
  args: { dictionary },
});

/**
 * The commands of the keys, by modifiers and the `code` of the key ("Ctrl+KeyA"),
 * so that a key keeps its place in every keyboard layout.
 */
const KEYS: Readonly<Record<string, CommandCall>> = {
  Space: BUTTONS.playPause,
  KeyS: BUTTONS.stop,
  "Ctrl+ArrowLeft": BUTTONS.seekBack,
  "Ctrl+ArrowRight": BUTTONS.seekForward,
  ArrowLeft: BUTTONS.previousCue,
  ArrowRight: BUTTONS.nextCue,
  Backspace: BUTTONS.cueStart,
  ArrowUp: { id: "play.volume-step", args: { delta: VOLUME_STEP } },
  ArrowDown: { id: "play.volume-step", args: { delta: -VOLUME_STEP } },
  KeyM: BUTTONS.mute,
  KeyF: BUTTONS.fullscreen,
  BracketLeft: { id: "play.speed-step", args: { steps: -1 } },
  BracketRight: { id: "play.speed-step", args: { steps: 1 } },
  Escape: { id: "app.escape" },
  Digit1: trackCommand("sub.toggle-visible", 1),
  Digit2: trackCommand("sub.toggle-visible", 2),
  KeyZ: offsetStepCommand(1, "earlier"),
  KeyX: offsetStepCommand(1, "later"),
  "Shift+KeyZ": offsetStepCommand(2, "earlier"),
  "Shift+KeyX": offsetStepCommand(2, "later"),
};

/**
 * The commands that a held key runs again and again: a step along a range or
 * through the Cues. Any other command runs once, or a held key would toggle back
 * and forth.
 */
const REPEATABLE: ReadonlySet<CommandId> = new Set<CommandId>([
  "play.seek-step",
  "play.volume-step",
  "sub.offset-step",
  "cue.previous",
  "cue.next",
]);

/** Whether the repeats of a held key run the command `id` again. */
export const repeatsWhileHeld = (id: CommandId) => REPEATABLE.has(id);

/**
 * The command bound to the key of a keydown event, if there is one. A key with a
 * modifier that its binding does not name is another key.
 */
export function commandOfKey(event: KeyboardEvent): CommandCall | undefined {
  const pressed = [
    event.ctrlKey && "Ctrl",
    event.altKey && "Alt",
    event.metaKey && "Meta",
    event.shiftKey && "Shift",
    event.code,
  ];
  return KEYS[pressed.filter(Boolean).join("+")];
}
