// Where the white bar of the interlaced clip is in the picture that a `<video>` shows. It
// moves 16 of 720 columns from field to field, so a picture with the lines of two fields
// has a comb at both edges of the bar (scripts/old-video-fixtures.ts).
import { shownPixels } from "./test-picture.ts";

/** Above it a part of a pixel belongs to the white bar, and below it to the black. */
const WHITE = 127;

/** The columns of the bar in one line: its first one, and the first one behind it. */
export interface BarLine {
  readonly left: number;
  readonly right: number;
}

/** The bar in every line of what `video` shows now, in shown pixels. */
export function barLines(video: HTMLVideoElement): BarLine[] {
  const { videoWidth: width, videoHeight: height } = video;
  const pixels = shownPixels(video);
  return Array.from({ length: height }, (_, line) => {
    const row = pixels.subarray(line * width * 4, (line + 1) * width * 4);
    const isWhite = Array.from(
      { length: width },
      (_, column) => row[column * 4]! > WHITE,
    );
    return {
      left: isWhite.indexOf(true),
      right: isWhite.lastIndexOf(true) + 1,
    };
  });
}

/**
 * How far an edge of the bar is apart at most in two neighbouring lines of what `video`
 * shows, in shown pixels.
 */
export function combOf(video: HTMLVideoElement): number {
  const lines = barLines(video);
  const steps = lines.slice(1).flatMap(({ left, right }, above) => {
    const line = lines[above]!;
    return [Math.abs(left - line.left), Math.abs(right - line.right)];
  });
  return Math.max(...steps);
}
