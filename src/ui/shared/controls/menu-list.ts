// The keys and the focus of an open list of items: the Speed menu, the Audio menu,
// the lists of the Subtitles menu and the app menu (PLAY-25, PLAY-27, UI-9).

/** How far down the list each key moves the focus. */
const MOVES: Readonly<Record<string, number>> = {
  ArrowUp: -1,
  ArrowDown: 1,
};

/** The items within `root`, those of radio lists and all others. */
const itemsIn = (root: HTMLElement) => [
  ...root.querySelectorAll<HTMLElement>('[role^="menuitem"]'),
];

/**
 * Puts the focus on the checked item within `element`, scrolled into view, or on
 * the first one where none is checked.
 */
export function focusChecked(element: HTMLElement): void {
  const items = itemsIn(element);
  const checked = items.find((item) => item.ariaChecked === "true");
  (checked ?? items[0])?.focus();
}

/**
 * Moves the focus `steps` items down, or up for a negative number, and stays at
 * the ends. From the button or the list itself it goes where `focusChecked` puts
 * it.
 */
function move(root: HTMLElement, steps: number): void {
  const items = itemsIn(root);
  const at = items.findIndex((item) => item === document.activeElement);
  if (at === -1) return focusChecked(root);
  items[Math.max(0, Math.min(at + steps, items.length - 1))]?.focus();
}

/**
 * Takes a key that an open list has a use for: Up and Down move the focus, Esc
 * calls `close`. The window must not get these: there Up and Down change the
 * volume. All other keys go on, and so does Esc without a `close`. `root` holds
 * the list and its button.
 */
export function takeListKey(
  event: KeyboardEvent,
  root: HTMLElement,
  close?: () => void,
): void {
  const steps = MOVES[event.code];
  const action =
    steps === undefined
      ? event.code === "Escape" && close
      : () => move(root, steps);
  if (!action) return;
  event.preventDefault();
  event.stopPropagation();
  action();
}
