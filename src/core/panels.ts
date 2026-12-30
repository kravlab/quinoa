// The panel that lies over the video, one at a time (UI-9), and the commands that
// open and close it (Appendix B).
import type { CommandHandlers } from "./commands.ts";
import { createValue, type Observable } from "./observable.ts";

/** What lies over the video: the app menu, the dictionary settings, Settings or About. */
export type PanelId = "menu" | "dictionaries" | "settings" | "about";

/** Which panel is open, and the way to change it. */
export interface Panels {
  /** null while there is none. */
  readonly open: Observable<PanelId | null>;
  /** Closes the panel, whichever is open. */
  close(): void;
  /** What carries out the commands about the panels. */
  readonly commands: Pick<
    CommandHandlers,
    | "app.close-panel"
    | "app.open-menu"
    | "app.open-settings"
    | "app.open-about"
    | "dict.open-settings"
  >;
}

/** No panel is open at first. */
export function createPanels({
  abandonPopUp,
}: {
  /** Closes the Translation pop-up, if one is open, and leaves the video as it is. */
  abandonPopUp: () => void;
}): Panels {
  const open = createValue<PanelId | null>(null);
  /** Closes the panel, whichever is open. */
  const close = () => open.set(null);
  /** Opens a panel in place of the pop-up and of another panel. */
  const openInstead = (panel: PanelId) => {
    abandonPopUp();
    open.set(panel);
  };
  return {
    open,
    close,
    commands: {
      "app.close-panel": close,
      // The button of the menu is a toggle, and the menu lies beside the pop-up.
      "app.open-menu": () => open.set(open.get() === "menu" ? null : "menu"),
      "app.open-settings": () => openInstead("settings"),
      "app.open-about": () => openInstead("about"),
      "dict.open-settings": () => openInstead("dictionaries"),
    },
  };
}
