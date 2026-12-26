// The binding table of the mobile UI: which button runs which command, as data
// with fixed defaults (UI-5, UI-6, Appendix B). It has no keys and no gestures
// (PLAY-17); a tap on a Word is the subtitle layer's.
import type { CommandCall } from "../../core/commands.ts";
import { SHARED_BUTTONS } from "../shared/control-commands.ts";

/** The commands of the buttons that always run the same one. */
export const BUTTONS = {
  ...SHARED_BUTTONS,
  stop: { id: "play.stop" },
  closePanel: { id: "app.close-panel" },
} as const satisfies Readonly<Record<string, CommandCall>>;
