// What the tests about the layout and the colours of the UI measure.
import { tick } from "svelte";
import type { Locator } from "vitest/browser";

/** Where an element, or the one that a locator finds, is in the window. */
export function boxOf(part: Element | Locator): DOMRect {
  const element = part instanceof Element ? part : part.element();
  return element.getBoundingClientRect();
}

/**
 * Lets the sizes that the UI follows be observed, which happens once a frame, and
 * the UI follow. Frames go on while the time of the tests is fake.
 */
export async function measured(): Promise<void> {
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
  await tick();
}

/** Whether the pointer would hit `element` where it is, once scrolled to. */
export function reachable(element: Element): boolean {
  element.scrollIntoView({ block: "nearest" });
  const { x, y, width, height } = element.getBoundingClientRect();
  return element.contains(
    document.elementFromPoint(x + width / 2, y + height / 2),
  );
}

/** The red, green, blue and alpha of a computed colour, each from 0 to 1. */
function channels(color: string): number[] {
  const [red = 0, green = 0, blue = 0, alpha = 1] = (
    color.match(/[\d.]+/g) ?? []
  ).map(Number);
  return [red / 255, green / 255, blue / 255, alpha];
}

/** The relative luminance of WCAG 2.2. */
function luminance(color: string): number {
  const [red = 0, green = 0, blue = 0] = channels(color).map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The contrast ratio of WCAG 2.2, from 1 to 21. */
export function contrast(one: string, other: string): number {
  const a = luminance(one);
  const b = luminance(other);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** The colour behind an element: its own, or that of what it lies on. */
function backgroundOf(element: Element): string {
  const { backgroundColor } = getComputedStyle(element);
  const alpha = channels(backgroundColor)[3];
  if (alpha === 1) return backgroundColor;
  if (alpha !== 0) throw new Error("A translucent background is not handled.");
  if (!element.parentElement) throw new Error("The page has no background.");
  return backgroundOf(element.parentElement);
}

/** The contrast of everything in `element` that holds text of its own. */
export function textContrasts(element: Element): Record<string, number> {
  const texts = [...element.querySelectorAll("*")].filter((each) =>
    [...each.childNodes].some(
      (node) => node instanceof Text && node.data.trim() !== "",
    ),
  );
  return Object.fromEntries(
    texts.map((each) => [
      each.textContent.trim(),
      contrast(getComputedStyle(each).color, backgroundOf(each)),
    ]),
  );
}
