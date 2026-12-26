// The binding table of the mobile UI: which button runs which command, as data
// with fixed defaults (UI-5, UI-6, Appendix B). It has no keys and no gestures
// (PLAY-17); a tap on a Word is the subtitle layer's. The shared controls, which
// are most buttons, bring their own fixed commands from control-commands.ts.
import type { CommandCall } from "../../core/commands.ts";
import { SHARED_BUTTONS } from "../shared/control-commands.ts";

/**
 * The commands of what only this UI has: its Back button, the swipe of the bottom
 * sheet and the system Back action (POP-19, UI-12).
 */
export const BUTTONS = {
  closePopUp: SHARED_BUTTONS.closePopUp,
  closePanel: SHARED_BUTTONS.closePanel,
} as const satisfies Readonly<Record<string, CommandCall>>;
