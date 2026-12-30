/** Which of the two UIs to load: they differ in input, not in features (UI-1). */
export type UiKind = "desktop" | "mobile";

/** What the user wants to be loaded; "auto" leaves it to the primary pointer. */
export type UiChoice = "auto" | UiKind;

/** Every choice there is, in the order the settings offer them (UI-3). */
export const UI_CHOICES: readonly UiChoice[] = ["auto", "desktop", "mobile"];

/**
 * Picks the UI that the user has chosen, and for "auto" the one that fits the
 * primary pointer (UI-2): a finger needs the touch UI, whatever the size of the
 * screen.
 */
export function chooseUi(
  choice: UiChoice,
  primaryPointerIsCoarse: boolean,
): UiKind {
  if (choice !== "auto") return choice;
  return primaryPointerIsCoarse ? "mobile" : "desktop";
}
