// Reads a look out of CSS that a dictionary holds, by letting the browser parse it.
import { NAMED_COLOURS } from "../../../core/subtitles/srt/named-colours.ts";
import type { ArticleLook } from "./article-tree.ts";

/**
 * An element that is on no page, so that nothing in its style is ever loaded. Its
 * document is empty, hence in quirks mode, where a colour may lack its "#", as it
 * may in the markup of a dictionary. Only its `style` object is written: a style
 * attribute, also a parsed one, is refused under the CSP of the app (BUILD-4).
 */
const probe = new DOMParser().parseFromString("", "text/html").body;

/**
 * Whether a font weight of CSS or Pango is a bold one; undefined when that is not
 * known, as for "inherit". From 600 on browsers choose the bold face of a font that
 * has only two.
 */
export function isBold(weight: string): boolean | undefined {
  if (/^(bold|bolder|ultrabold|heavy)$/.test(weight)) return true;
  if (/^(normal|lighter|light|ultralight)$/.test(weight)) return false;
  return /^\d+$/.test(weight) ? Number(weight) >= 600 : undefined;
}

/** Whether a font style of CSS or Pango is a slanted one; undefined when that is not known. */
export function isItalic(style: string): boolean | undefined {
  if (/^(italic|oblique)/.test(style)) return true;
  return style === "normal" ? false : undefined;
}

/** What the attribute `style` says about the look of a text. */
export function cssLook(style: string | null): ArticleLook {
  if (style === null) return {};
  probe.style.cssText = style;
  const { color, fontWeight, fontStyle } = probe.style;
  return {
    bold: isBold(fontWeight),
    italic: isItalic(fontStyle),
    colour: colourOf(color),
  };
}

/** What the browser writes for an opaque colour that is given in numbers. */
const OPAQUE = /^rgb\(\d+, \d+, \d+\)$/;

/**
 * The attribute `value` as an opaque colour of its own, or undefined when it is
 * none: neither what refers to something else, such as "inherit", "currentcolor"
 * or "var(--x)", nor what would hide the text, as "transparent" does.
 */
export function colourOf(value: string | null): string | undefined {
  probe.style.color = "";
  probe.style.color = value ?? "";
  const { color } = probe.style;
  return OPAQUE.test(color) || Object.hasOwn(NAMED_COLOURS, color)
    ? color
    : undefined;
}
