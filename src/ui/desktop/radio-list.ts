// The keys and the focus of an open list of radio items: the Speed menu and the
// lists of the Subtitles menu (PLAY-25, PLAY-27).

/** How far down the list each key moves the focus. */
const MOVES: Readonly<Record<string, number>> = {
  ArrowUp: -1,
  ArrowDown: 1,
};

/** Puts the focus on the checked item within `element`, scrolled into view. */
export function focusChecked(element: HTMLElement): void {
  element.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
}

/**
 * Moves the focus `steps` items down, or up for a negative number, and stays at
 * the ends. From the button or the list itself it goes to the checked item.
 */
function move(root: HTMLElement, steps: number): void {
  const items = [
    ...root.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
  ];
  const at = items.findIndex((item) => item === document.activeElement);
  if (at === -1) return focusChecked(root);
  items[Math.max(0, Math.min(at + steps, items.length - 1))]?.focus();
}

/**
 * Takes a key that an open list has a use for: Up and Down move the focus, Esc
 * calls `close`. The window must not get these: there Up and Down change the
 * volume. All other keys go on. `root` holds the list and its button.
 */
export function takeListKey(
  event: KeyboardEvent,
  root: HTMLElement,
  close: () => void,
): void {
  const steps = MOVES[event.code];
  if (steps === undefined && event.code !== "Escape") return;
  event.preventDefault();
  event.stopPropagation();
  if (steps === undefined) close();
  else move(root, steps);
}
