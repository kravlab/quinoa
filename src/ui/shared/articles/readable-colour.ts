// Makes the colours of a dictionary, which are chosen for white paper, readable on
// the dark theme (UI-11).
import { NAMED_COLOURS } from "../../../core/subtitles/srt/named-colours.ts";

/** The red, green and blue of a colour, each from 0 to 255. */
type Channels = readonly number[];

/**
 * What articles lie on: the `--panel` of the desktop UI (#1b1d22), which code shared
 * with the mobile UI cannot read. The panel of a UI may be darker, not lighter; a
 * test of the desktop UI measures the contrast on the real one.
 */
const GROUND: Channels = [27, 29, 34];

/** The contrast that level AA of WCAG demands of a text of normal size. */
const ENOUGH = 4.5;

/** The channels of a colour as `colourOf` gives it: a CSS name or "rgb(r, g, b)". */
function channelsOf(colour: string): Channels {
  const hex = NAMED_COLOURS[colour];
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

/** What a text must have at least of `luminance` to be readable on the ground. */
const LEAST_LUMINANCE = ENOUGH * (luminance(GROUND) + 0.05) - 0.05;

/** These channels, mixed with `step` parts in 255 of white. */
const lightened = (channels: Channels, step: number): Channels =>
  channels.map((value) => Math.round(value + ((255 - value) * step) / 255));

/**
 * The colour to draw a text of an article in whose own colour is `colour`, as
 * `colourOf` gives it: mixed with as little white as makes it readable, which keeps
 * its hue. One that is readable already comes back as it is.
 */
export function readableColour(colour: string): string {
  const own = channelsOf(colour);
  if (luminance(own) >= LEAST_LUMINANCE) return colour;
  let step = 1;
  // The last step is white, which is readable.
  while (step < 255 && luminance(lightened(own, step)) < LEAST_LUMINANCE) {
    step += 1;
  }
  return `rgb(${lightened(own, step).join(", ")})`;
}
