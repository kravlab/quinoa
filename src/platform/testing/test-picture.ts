// Which picture of the short clips a `<video>` shows. They all show the same moving test
// picture, so the one that Chrome plays by itself tells what belongs to each moment
// (scripts/ffmpeg-fixtures.ts).
import { untilShown } from "./shown-colour.ts";
import { videoFixture } from "./video-files.ts";

/** What all short clips have: pictures, pictures a second, and their size. */
const PICTURES = 50;
const RATE = 25;
const WIDTH = 160;
const HEIGHT = 90;

/** What `video` shows now, as red, green, blue and alpha of each pixel. */
export function shownPixels(video: HTMLVideoElement): Uint8ClampedArray {
  const { videoWidth: width, videoHeight: height } = video;
  const context = new OffscreenCanvas(width, height).getContext("2d")!;
  context.drawImage(video, 0, 0);
  return context.getImageData(0, 0, width, height).data;
}

/** Loads each picture of the clip that Chrome decodes by itself. */
async function loadPictures(): Promise<Uint8ClampedArray[]> {
  const { file } = await videoFixture("h264-aac.mp4");
  const video = document.createElement("video");
  video.src = URL.createObjectURL(file);
  await new Promise((resolve) =>
    video.addEventListener("loadeddata", resolve, { once: true }),
  );
  const pictures: Uint8ClampedArray[] = [];
  for (let number = 0; number < PICTURES; number += 1) {
    await untilShown(video, () => {
      // The middle of the time that the picture is shown.
      video.currentTime = (number + 0.5) / RATE;
    });
    pictures.push(shownPixels(video));
  }
  URL.revokeObjectURL(video.src);
  return pictures;
}

/** The pictures once they are loaded, as loading them takes a while. */
let loaded: Promise<Uint8ClampedArray[]> | null = null;

/** How much two pictures differ. */
const difference = (one: Uint8ClampedArray, other: Uint8ClampedArray) =>
  one.reduce((sum, part, at) => sum + Math.abs(part - other[at]!), 0);

/**
 * The number, from 0 on, of the picture that `video` shows now: the one that is most
 * like it. Codecs change a picture much less than a single step of its movement does.
 */
export async function shownNumber(video: HTMLVideoElement): Promise<number> {
  const { videoWidth, videoHeight } = video;
  if (videoWidth !== WIDTH || videoHeight !== HEIGHT) {
    throw new Error("The video does not show the test picture.");
  }
  const shown = shownPixels(video);
  loaded ??= loadPictures();
  const differences = (await loaded).map((one) => difference(one, shown));
  return differences.indexOf(Math.min(...differences));
}
