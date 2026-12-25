// The page going out of sight, which may be the last thing it hears of: the
// browser can end a hidden page without a further event.

/**
 * Calls `onHidden` every time `target` becomes hidden, for as long as the page
 * lives.
 */
export function watchPageHidden(
  onHidden: () => void,
  target: Document = document,
): void {
  target.addEventListener("visibilitychange", () => {
    // The event also tells that the page is back, which nobody asked about.
    if (target.visibilityState === "hidden") onHidden();
  });
}

/**
 * Calls `onUnload` every time the page is about to be left or reloaded, which
 * may still not happen. A write begun when the page is hidden can be lost with
 * it, as a page that is left is hidden only at its very end; this comes before
 * the way to the next page begins. Not every page that ends hears of it, so it
 * is no substitute for `watchPageHidden`.
 */
export function watchPageUnload(
  onUnload: () => void,
  target: EventTarget = window,
): void {
  target.addEventListener("beforeunload", () => onUnload());
}
