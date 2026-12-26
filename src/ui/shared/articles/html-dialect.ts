// What the elements of HTML mean in an article (type h).
import { colourOf, cssLook } from "./css-look.ts";
import {
  lookWithin,
  named,
  type Dialect,
  type ElementRole,
} from "./element-role.ts";

/** What a browser puts on lines of its own, without a look. */
const BLOCKS =
  "article aside blockquote caption center dd details div dl dt fieldset " +
  "figcaption figure footer form header hr legend main nav p section " +
  "summary table tr";

/** The elements that mean more than their text, by their names. */
const ROLES: ReadonlyMap<string, ElementRole> = new Map([
  ...named("b strong", { look: { bold: true } }),
  ...named("th", { kind: "cell", look: { bold: true } }),
  ...named("td", { kind: "cell" }),
  ...named("i em cite dfn var", { look: { italic: true } }),
  ...named("br", { kind: "break" }),
  ...named(BLOCKS, { kind: "block" }),
  ...named("ul menu dir", { kind: "list" }),
  ...named("ol", { kind: "ordered-list" }),
  ...named("li", { kind: "item" }),
  ...named("pre", { kind: "block", keepsSpace: true }),
  ...named("h1 h2 h3 h4 h5 h6", { kind: "block", look: { bold: true } }),
  ...named("address", { kind: "block", look: { italic: true } }),
]);

export const HTML: Dialect = {
  roleOf(element) {
    const role =
      element.localName === "font"
        ? { look: { colour: colourOf(element.getAttribute("color")) } }
        : (ROLES.get(element.localName) ?? {});
    const styled = cssLook(element.getAttribute("style"));
    return { ...role, look: lookWithin(role.look ?? {}, styled) };
  },
  keepsSpace: false,
};
