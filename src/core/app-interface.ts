// What createApp gives: all that the UI and the composition root have of the app.
import type { Commands } from "./commands.ts";
import type { DictionariesView } from "./dictionaries/dictionaries.ts";
import type { Fullscreen } from "./fullscreen.ts";
import type { Notice } from "./notices.ts";
import type { Observable } from "./observable.ts";
import type { OldFormatsView } from "./old-formats.ts";
import type { PanelId } from "./panels.ts";
import type { Player } from "./player.ts";
import type { UiChoice } from "./ui-choice.ts";

/** Everything the UI reads and does goes through this (ARCH-7). */
export interface App {
  readonly commands: Commands;
  readonly player: Player;
  /** What the UI may read of it: entering and leaving go through commands. */
  readonly fullscreen: Pick<Fullscreen, "available" | "active">;
  /** The panel open over the video (UI-9); null while there is none. */
  readonly openPanel: Observable<PanelId | null>;
  /** The UI that the user has chosen; another one applies at the next start (UI-3). */
  readonly uiChoice: Observable<UiChoice>;
  /**
   * The UI choice to start with: the stored one, or "auto" when it cannot be read
   * within 1 s (UI-2). It never rejects.
   */
  readonly uiChoiceAtStart: Promise<UiChoice>;
  /** The commit that was built, which About shows (UI-4). */
  readonly buildVersion: string;
  readonly dictionaries: DictionariesView;
  /** The decoder of old video formats, for the first start and Settings. */
  readonly oldFormats: OldFormatsView;
  readonly notices: {
    readonly visible: Observable<readonly Notice[]>;
    /** Removes the Notice the user closed; an unknown id changes nothing. */
    close(id: number): void;
  };
  /** Call it when the UI is shown, which a start needs to succeed (BUILD-15). */
  uiStarted(): void;
  /**
   * Call it when a file of the app cannot be loaded, which a reload may repair
   * (BUILD-15); the failure itself still goes to `reportUnexpectedError`.
   */
  fileMissing(): void;
  /** For the global handlers of failures that no command caused (ERR-14). */
  reportUnexpectedError(cause: unknown): void;
  /**
   * Call it when the page becomes hidden or is about to be left, which may be the
   * last that is heard of it: it saves the open video (STORE-11).
   */
  pageHidden(): void;
  /**
   * Call it when the page becomes visible again: what another tab has changed of the
   * Dictionary list may not have reached this one while it was hidden (STORE-23).
   */
  pageVisible(): void;
}
