// The binding table of the desktop UI: which input runs which command, as data
// with fixed defaults (UI-5, UI-6, Appendix B). The shared controls bring their own
// fixed commands from control-commands.ts.
import type { CommandCall, CommandId } from "../../core/commands.ts";
import { VOLUME_STEP } from "../../core/sound.ts";
import {
  offsetStepCommand,
  SHARED_BUTTONS,
  trackCommand,
} from "../shared/control-commands.ts";

/** The commands of the buttons in the components of this UI, not the shared ones. */
export const BUTTONS = {
  closePanel: SHARED_BUTTONS.closePanel,
} as const satisfies Readonly<Record<string, CommandCall>>;

/**
 * The commands of the keys, by modifiers and the `code` of the key ("Ctrl+KeyA"),
 * so that a key keeps its place in every keyboard layout.
 */
const KEYS: Readonly<Record<string, CommandCall>> = {
  Space: SHARED_BUTTONS.playPause,
  KeyS: SHARED_BUTTONS.stop,
  "Ctrl+ArrowLeft": SHARED_BUTTONS.seekBack,
  "Ctrl+ArrowRight": SHARED_BUTTONS.seekForward,
  ArrowLeft: SHARED_BUTTONS.previousCue,
  ArrowRight: SHARED_BUTTONS.nextCue,
  Backspace: SHARED_BUTTONS.cueStart,
  ArrowUp: { id: "play.volume-step", args: { delta: VOLUME_STEP } },
  ArrowDown: { id: "play.volume-step", args: { delta: -VOLUME_STEP } },
  KeyM: SHARED_BUTTONS.mute,
  KeyA: { id: "play.next-audio-track" },
  KeyF: SHARED_BUTTONS.fullscreen,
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
