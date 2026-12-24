// How the tests of the desktop UI find the frame rate items of a track and their
// lists.
import type { FrameRateSide } from "../../../core/subtitles/frame-rate.ts";
import type { TrackNumber } from "../../../core/subtitles/track-number.ts";
import { trackRow } from "./subtitles-menu.ts";

/** The two sides of a correction, each with a list. */
export const SIDES = ["source", "target"] as const;

/** The names of the two items, before their values. */
const NAMES: Readonly<Record<FrameRateSide, string>> = {
  source: "Source frame rate",
  target: "Target frame rate",
};

/** What the button of a frame rate item says while `value` is picked. */
export const frameRateText = (side: FrameRateSide, value: string) =>
  `${NAMES[side]}: ${value}`;

/** The button of a frame rate item, whose name tells the current value. */
export const frameRateButton = (track: TrackNumber, side: FrameRateSide) =>
  trackRow(track).getByRole("button", {
    name: new RegExp(`^${NAMES[side]}: `),
  });

/** The open list of a frame rate item. */
export const frameRateList = (track: TrackNumber, side: FrameRateSide) =>
  trackRow(track).getByRole("menu", { name: NAMES[side], exact: true });

/** The item with exactly this name in the open list. */
export const frameRateOption = (
  track: TrackNumber,
  side: FrameRateSide,
  name: string,
) =>
  frameRateList(track, side).getByRole("menuitemradio", { name, exact: true });

/** Opens a list and clicks its item of this name. */
export async function chooseFrameRate(
  track: TrackNumber,
  side: FrameRateSide,
  name: string,
): Promise<void> {
  await frameRateButton(track, side).click();
  await frameRateOption(track, side, name).click();
}
