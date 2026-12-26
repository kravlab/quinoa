// What the elements of the markup of Pango mean in an article (type g).
import { colourOf, isBold, isItalic } from "./css-look.ts";
import type { Dialect } from "./element-role.ts";
import { xmlAsHtml } from "./xml-as-html.ts";

/** The value of the attribute that has one of these names, or "". */
const valueOf = (element: Element, ...names: string[]): string =>
  names
    .map((name) => element.getAttribute(name))
    .find((value) => value !== null) ?? "";

export const PANGO: Dialect = {
  prepare: xmlAsHtml,
  roleOf(element) {
    switch (element.localName) {
      case "b":
        return { look: { bold: true } };
      case "i":
        return { look: { italic: true } };
      case "span":
        return {
          look: {
            bold: isBold(valueOf(element, "weight", "font_weight")),
            italic: isItalic(valueOf(element, "style", "font_style")),
            colour: colourOf(
              valueOf(element, "foreground", "fgcolor", "color"),
            ),
          },
        };
      default:
        return {};
    }
  },
  keepsSpace: true,
};
