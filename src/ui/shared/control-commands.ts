// The commands that the controls of both UIs run. The shared controls take theirs
// from here; which of its own inputs runs what is in the binding table of each UI
// (UI-6).
import type { CommandCall, TrackCommandId } from "../../core/commands.ts";
import type { Speed } from "../../core/speed.ts";
import type { Encoding } from "../../core/subtitles/encodings.ts";
import type {
  FrameRate,
  FrameRateSide,
} from "../../core/subtitles/frame-rate.ts";
import { OFFSET_STEP_MS } from "../../core/subtitles/timing.ts";
import type { TrackNumber } from "../../core/subtitles/track-number.ts";
import type { UiChoice } from "../../core/ui-choice.ts";

/**
 * The commands of the buttons in both UIs that always run the same one. The table
 * of each UI takes in those that its own inputs run too.
 */
export const SHARED_BUTTONS = {
  playPause: { id: "play.toggle" },
  stop: { id: "play.stop" },
  seekBack: { id: "play.seek-step", args: { ms: -5_000 } },
  seekForward: { id: "play.seek-step", args: { ms: 5_000 } },
  previousCue: { id: "cue.previous" },
  nextCue: { id: "cue.next" },
  cueStart: { id: "cue.start-of-current" },
  mute: { id: "play.toggle-mute" },
  fullscreen: { id: "play.toggle-fullscreen" },
  openFile: { id: "app.open-file" },
  closePopUp: { id: "pop.close" },
  dictionarySettings: { id: "dict.open-settings" },
  addDictionaries: { id: "dict.import" },
  closePanel: { id: "app.close-panel" },
  appMenu: { id: "app.open-menu" },
  settings: { id: "app.open-settings" },
  about: { id: "app.open-about" },
  install: { id: "app.install" },
  downloadDecoder: { id: "app.download-decoder" },
  downloadDecoderAndOpen: { id: "app.download-decoder-and-open" },
  removeDecoder: { id: "app.remove-decoder" },
  declineDecoder: { id: "app.decline-decoder" },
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

/** The command of a row of the Audio menu, which gives its Audio track. */
export const audioTrackCommand = (number: number): CommandCall => ({
  id: "play.set-audio-track",
  args: { number },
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

/** The command of a typed Subtitle offset, which gives the offset it sets. */
export const setOffsetCommand = (
  track: TrackNumber,
  ms: number,
): CommandCall => ({ id: "sub.set-offset", args: { track, ms } });

/** The command of an item of a frame rate list of a track; null is "Not set". */
export const frameRateCommand = (
  track: TrackNumber,
  side: FrameRateSide,
  fps: FrameRate | null,
): CommandCall => ({ id: "sub.set-frame-rate", args: { track, side, fps } });

/** The command of a button of the UI choice in Settings. */
export const uiChoiceCommand = (ui: UiChoice): CommandCall => ({
  id: "app.set-ui",
  args: { ui },
});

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
