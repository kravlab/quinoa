// The color attribute of an SRT <font> tag (SUB-21).
import { NAMED_COLOURS } from "../../named-colours.ts";

// One attribute after another, so that nothing inside a name or a value is
// read as an attribute. A value is in double, single or no quotes.
const ATTRIBUTE = /([^\s=/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+)))?/g;

const HEX = /^#(?:[0-9a-f]{3}){1,2}$/;

/** A colour value as lower-case `#rrggbb`, or null when it is not known. */
function toColour(value: string): string | null {
  const name = value.toLowerCase();
  if (HEX.test(name)) {
    return name.length === 7 ? name : name.replace(/[0-9a-f]/g, "$&$&");
  }
  return Object.hasOwn(NAMED_COLOURS, name) ? NAMED_COLOURS[name] : null;
}

/**
 * The colour the attributes of a <font> tag give, or null when they have no
 * `color` with a known value. `face` and `size` are ignored.
 */
export function fontColour(attributes: string): string | null {
  for (const [, name, double, single, bare] of attributes.matchAll(ATTRIBUTE)) {
    if (name.toLowerCase() === "color") {
      return toColour(double ?? single ?? bare ?? "");
    }
  }
  return null;
}
