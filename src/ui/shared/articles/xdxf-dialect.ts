// What the elements of XDXF mean in an article (type x): those of the standard, and
// of its older drafts, which most dictionaries follow.
import { colourOf } from "./css-look.ts";
import { named, type Dialect, type ElementRole } from "./element-role.ts";
import { xmlAsHtml } from "./xml-as-html.ts";

/**
 * What <tr>, a transcription, is called for the parser of HTML: it takes a <tr> for
 * the row of a table, and drops one without a table around it.
 */
const TRANSCRIPTION = "xdxf-tr";

/** The parts of an article. The standard has no `blockquote`, but StarDict reads it. */
const BLOCKS =
  "ar blockquote categ def deftext etm ex_orig ex_tran ex_transl sr";

/** The elements that mean more than their text, by their names. */
const ROLES: ReadonlyMap<string, ElementRole> = new Map([
  ...named("b dtrn mrkd", { look: { bold: true } }),
  ...named("abbr abr i pos", { look: { italic: true } }),
  ...named("k", { kind: "block", look: { bold: true } }),
  ...named("ex gr", { kind: "block", look: { italic: true } }),
  ...named(BLOCKS, { kind: "block" }),
  ...named(TRANSCRIPTION, { look: { phonetic: true } }),
  ...named("br", { kind: "break" }),
]);

export const XDXF: Dialect = {
  prepare: (body) =>
    xmlAsHtml(body).replaceAll(/<(\/?)tr(?=[\s/>])/g, `<$1${TRANSCRIPTION}`),
  // Without a colour of its own the standard leaves the choice to the app, which
  // keeps the one of the text: that is readable on any ground.
  roleOf(element) {
    switch (element.localName) {
      case "c":
        return { look: { colour: colourOf(element.getAttribute("c")) } };
      case "rref":
        // Older drafts have the name of the file here, revision 33 moved it to
        // `lctn`.
        return element.hasAttribute("lctn") ? {} : { kind: "foreign" };
      default:
        return ROLES.get(element.localName) ?? {};
    }
  },
  // The standard knows only <br/>, but dictionaries break their lines by hand too.
  keepsSpace: true,
};
