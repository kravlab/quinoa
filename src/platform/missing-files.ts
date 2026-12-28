// The files of the app that a running page can no longer load (BUILD-15).

/**
 * Calls `onMissing` each time a part of the app that `target` imports later cannot be
 * loaded, for as long as the page lives.
 */
export function watchMissingFiles(
  onMissing: () => void,
  target: EventTarget = window,
): void {
  // Vite fires it on the window. Its default stays, which is that the import rejects:
  // it would resolve with undefined otherwise.
  target.addEventListener("vite:preloadError", () => onMissing());
}
