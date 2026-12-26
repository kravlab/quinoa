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

/**
 * Which element takes the place of the focused one when it goes: the next one in
 * `list` that matches `selector` as it does, or else the one before it. Undefined
 * when there is none, or when the focused one does not match.
 */
export function successorOfFocused(
  list: HTMLElement | null,
  selector: string,
): HTMLElement | undefined {
  const all = [...(list?.querySelectorAll<HTMLElement>(selector) ?? [])];
  const at = all.findIndex((one) => one === document.activeElement);
  return at === -1 ? undefined : (all[at + 1] ?? all[at - 1]);
}

/**
 * Keeps the focus where it is within `moving`, whose elements are about to change
 * their order: one that the browser takes out and puts in elsewhere drops it to
 * the page. Call it before they move, and what it returns once they have.
 */
export function keepFocusIn(moving: HTMLElement | null): () => void {
  const focused = document.activeElement;
  if (!(focused instanceof HTMLElement) || !moving?.contains(focused)) {
    return () => {};
  }
  return () => {
    if (document.activeElement === document.body) focused.focus();
  };
}
