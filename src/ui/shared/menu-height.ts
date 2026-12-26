// How high a menu above the control panel may be, for the stylesheets of both
// menus.

/**
 * The `max-height` of a menu that stands above the whole panel, whose area is its
 * containing block: 100 % is the height of that. A low window scrolls the menu
 * instead of cutting it off. It also stays below the stack of Notices, which
 * covers `coveredTop` px of the window (ERR-8), but keeps 8rem where the window
 * has them.
 */
export const heightAbovePanel = (coveredTop: number) =>
  `min(100dvh - 100% - 0.5rem, max(8rem, 100dvh - 100% - ${coveredTop}px))`;
