/** Which of the two UIs to load: they differ in input, not in features (UI-1). */
export type UiKind = "desktop" | "mobile";

/**
 * Picks the UI from the primary pointer (UI-2): a finger needs the touch UI,
 * whatever the size of the screen.
 */
export function chooseUi(primaryPointerIsCoarse: boolean): UiKind {
  return primaryPointerIsCoarse ? "mobile" : "desktop";
}
