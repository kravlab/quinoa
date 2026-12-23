// The binding table of the desktop UI: which input runs which command, as data
// with fixed defaults (UI-5, UI-6, Appendix B).
import type { CommandCall } from "../../core/commands.ts";

/** The commands of the buttons that always run the same one. */
export const BUTTONS = {
  openFile: { id: "app.open-file" },
  playPause: { id: "play.toggle" },
} as const satisfies Readonly<Record<string, CommandCall>>;

/** The command of the time slider, which gives the time it is set to. */
export const seekCommand = (ms: number): CommandCall => ({
  id: "play.seek-to",
  args: { ms },
});

/**
 * The commands of the keys, by modifiers and the `code` of the key ("Ctrl+KeyA"),
 * so that a key keeps its place in every keyboard layout.
 */
const KEYS: Readonly<Record<string, CommandCall>> = {
  Space: { id: "play.toggle" },
};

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
