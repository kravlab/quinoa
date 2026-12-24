// The binding table of the desktop UI: which input runs which command, as data
// with fixed defaults (UI-5, UI-6, Appendix B).
import type { CommandCall, CommandId } from "../../core/commands.ts";
import { VOLUME_STEP } from "../../core/sound.ts";
import type { Speed } from "../../core/speed.ts";

/** The commands of the buttons that always run the same one. */
export const BUTTONS = {
  openFile: { id: "app.open-file" },
  playPause: { id: "play.toggle" },
  stop: { id: "play.stop" },
  seekBack: { id: "play.seek-step", args: { ms: -5_000 } },
  seekForward: { id: "play.seek-step", args: { ms: 5_000 } },
  mute: { id: "play.toggle-mute" },
  fullscreen: { id: "play.toggle-fullscreen" },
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
 * The commands of the keys, by modifiers and the `code` of the key ("Ctrl+KeyA"),
 * so that a key keeps its place in every keyboard layout.
 */
const KEYS: Readonly<Record<string, CommandCall>> = {
  Space: BUTTONS.playPause,
  KeyS: BUTTONS.stop,
  "Ctrl+ArrowLeft": BUTTONS.seekBack,
  "Ctrl+ArrowRight": BUTTONS.seekForward,
  ArrowUp: { id: "play.volume-step", args: { delta: VOLUME_STEP } },
  ArrowDown: { id: "play.volume-step", args: { delta: -VOLUME_STEP } },
  KeyM: BUTTONS.mute,
  KeyF: BUTTONS.fullscreen,
  BracketLeft: { id: "play.speed-step", args: { steps: -1 } },
  BracketRight: { id: "play.speed-step", args: { steps: 1 } },
  Escape: { id: "app.escape" },
};

/**
 * The commands that a held key runs again and again: a step along a range. Any
 * other command runs once, or a held key would toggle back and forth.
 */
const REPEATABLE: ReadonlySet<CommandId> = new Set<CommandId>([
  "play.seek-step",
  "play.volume-step",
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
