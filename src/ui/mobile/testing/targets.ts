// What the tests about the layout of the mobile UI measure on its controls.

/** The screens that the layout has to fit: phones, upright and on their side. */
export const SCREENS = [
  [320, 568],
  [360, 740],
  [412, 915],
  [740, 360],
  [844, 390],
] as const;

/** The least width and height of what a finger presses (UI-11). */
const TARGET_PX = 48;

/** Everything on the screen that is pressed or dragged. */
export const controls = (within: Element = document.body): Element[] => [
  ...within.querySelectorAll("button, input, a, select, [role^='menuitem']"),
];

/** What a control is called, for the message of a failed test. */
const nameOf = (control: Element) =>
  control.getAttribute("aria-label") ?? control.textContent.trim();

/** The controls that are too small for a finger, with their sizes (UI-11). */
export const tooSmall = (): string[] =>
  controls().flatMap((control) => {
    const { width, height } = control.getBoundingClientRect();
    // Layout rounds to 1/64 px.
    const least = TARGET_PX - 0.02;
    return width >= least && height >= least
      ? []
      : [`${nameOf(control)}: ${width} x ${height}`];
  });

/** The controls that reach beyond the left or the right edge of the screen. */
export const beyondTheSides = (): string[] =>
  controls()
    .filter((control) => {
      const { left, right } = control.getBoundingClientRect();
      return left < 0 || right > innerWidth;
    })
    .map(nameOf);

/** Whether all of `element` is on the screen. */
export function onScreen(element: Element): boolean {
  const { left, right, top, bottom } = element.getBoundingClientRect();
  return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight;
}
