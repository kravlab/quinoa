// How the tests of the desktop UI find the Encoding item of a track and its list.
import type { TrackNumber } from "../../../core/subtitles/track-number.ts";
import { trackRow } from "./subtitles-menu.ts";

/** The button of the Encoding item, whose name tells the current encoding. */
export const encodingButton = (track: TrackNumber) =>
  trackRow(track).getByRole("button", { name: /^Encoding: / });

/** The open list of the Encoding item of a track. */
export const encodingList = (track: TrackNumber) =>
  trackRow(track).getByRole("menu", { name: "Encoding" });

/** The names of the items within `element`, in their order. */
export const namesIn = (element: Element) =>
  [...element.querySelectorAll('[role="menuitemradio"]')].map((item) =>
    item.textContent.trim(),
  );

/** The names of all items of the open list of a track. */
export const itemNames = (track: TrackNumber) =>
  namesIn(encodingList(track).element());

/** The item with exactly this name in the open list of a track. */
export const encodingItem = (track: TrackNumber, name: string) =>
  encodingList(track).getByRole("menuitemradio", { name, exact: true });

/** The names of the items that have `attribute` set to true. */
export const marked = (
  track: TrackNumber,
  attribute: "aria-checked" | "aria-current",
) =>
  [
    ...encodingList(track).element().querySelectorAll(`[${attribute}="true"]`),
  ].map((item) => item.textContent.trim());

/** How the item with this name looks. */
export function lookOf(track: TrackNumber, name: string) {
  const element = encodingItem(track, name).element();
  const { color, backgroundColor, boxShadow } = getComputedStyle(element);
  return { color, backgroundColor, boxShadow };
}
