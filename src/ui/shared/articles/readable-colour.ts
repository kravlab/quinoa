// Makes the colours of a dictionary, which are chosen for white paper, readable on
// the dark theme (UI-11).
import { NAMED_COLOURS } from "../../../core/named-colours.ts";

/** The red, green and blue of a colour, each from 0 to 255. */
type Channels = readonly number[];

/** The contrast that level AA of WCAG demands of a text of normal size. */
const ENOUGH = 4.5;

/**
 * The channels of a colour: a CSS name or "rgb(r, g, b)", as `colourOf` gives it,
 * or "#rrggbb".
 */
function channelsOf(colour: string): Channels {
  const hex = colour.startsWith("#") ? colour : NAMED_COLOURS[colour];
  return hex === undefined
    ? (colour.match(/\d+/g) ?? []).map(Number)
    : [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
}

/** The relative luminance of WCAG 2.2, from 0 to 1. */
function luminance(channels: Channels): number {
  const [red = 0, green = 0, blue = 0] = channels.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** `leastLuminance` of each ground asked for, of which a UI has very few. */
const leastByGround = new Map<string, number>();

/**
 * What a text must have at least of `luminance` to be readable on `ground`. It is
 * worked out once for each, not for every coloured run of an article.
 */
function leastLuminance(ground: string): number {
  let least = leastByGround.get(ground);
  if (least === undefined) {
    least = ENOUGH * (luminance(channelsOf(ground)) + 0.05) - 0.05;
    leastByGround.set(ground, least);
  }
  return least;
}

/** These channels, mixed with `step` parts in 255 of white. */
const lightened = (channels: Channels, step: number): Channels =>
  channels.map((value) => Math.round(value + ((255 - value) * step) / 255));

/**
 * The colour to draw a text of an article in whose own colour is `colour`, as
 * `colourOf` gives it: mixed with as little white as makes it readable on `ground`,
 * the dark "#rrggbb" that the article lies on, which keeps its hue. One that is
 * readable already comes back as it is.
 */
export function readableColour(colour: string, ground: string): string {
  const own = channelsOf(colour);
  const least = leastLuminance(ground);
  if (luminance(own) >= least) return colour;
  let step = 1;
  // The last step is white, which is readable.
  while (step < 255 && luminance(lightened(own, step)) < least) {
    step += 1;
  }
  return `rgb(${lightened(own, step).join(", ")})`;
}
