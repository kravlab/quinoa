// Which second of the clock clip a `<video>` shows: each has a colour of its own
// (scripts/old-video-fixtures.ts).

/** The colours of the seconds 0 to 7, as red, green and blue being there or not. */
const COLOURS = {
  red: "100",
  lime: "010",
  blue: "001",
  yellow: "110",
  magenta: "101",
  cyan: "011",
  white: "111",
  black: "000",
} as const;

export type Colour = keyof typeof COLOURS;

/** The colour of the picture that `video` shows now, in its middle unless told where. */
export function shownColour(
  video: HTMLVideoElement,
  x = video.videoWidth / 2,
  y = video.videoHeight / 2,
): Colour {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d")!;
  context.drawImage(video, x, y, 1, 1, 0, 0, 1, 1);
  const { data } = context.getImageData(0, 0, 1, 1);
  const parts = [...data.slice(0, 3)];
  const key = parts.map((part) => (part > 127 ? "1" : "0")).join("");
  const found = Object.entries(COLOURS).find(([, bits]) => bits === key);
  return found![0] as Colour;
}

/** A picture of the clip starts at most this long before a position, in seconds. */
const PICTURE_SECONDS = 1 / 25 + 0.001;

/**
 * Resolves when the paused `video` shows the picture of its position after `seek`, which
 * has to lead to another picture than the one before.
 */
export async function untilShown(
  video: HTMLVideoElement,
  seek: () => void,
): Promise<void> {
  const shown = new Promise<void>((resolve) => {
    /** Passes over the picture of an earlier position, which may still come. */
    const look: VideoFrameRequestCallback = (_, { mediaTime }) => {
      if (Math.abs(video.currentTime - mediaTime) < PICTURE_SECONDS) resolve();
      else video.requestVideoFrameCallback(look);
    };
    video.requestVideoFrameCallback(look);
  });
  seek();
  // "seeked" may come before the picture does.
  await shown;
}

/** The colour of the picture that `untilShown` waits for. */
export async function colourAfter(
  video: HTMLVideoElement,
  seek: () => void,
): Promise<Colour> {
  await untilShown(video, seek);
  return shownColour(video);
}
