// The focus of an element that is about to go.

/**
 * Hands the focus on through `refocus` when it is within `leaving`, which is
 * about to go: it would drop to the page, which closes the Subtitles menu. Call
 * it before the element goes, as in an `$effect.pre`. There is no element while
 * its component is not on the page yet.
 */
export function handFocusOn(
  leaving: HTMLElement | undefined,
  refocus: () => void,
): void {
  if (leaving?.contains(document.activeElement)) refocus();
}
