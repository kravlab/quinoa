// Entry of a filter Worker: it deinterlaces and scales with a libav.js of its own,
// while the conversion Worker goes on reading and decoding.
import { toErrorData } from "../error-data.ts";
import type {
  FilterAnswer,
  FilteredPicture,
  FilterRequest,
} from "./filter-messages.ts";
import type { LibAv } from "./libav.ts";
import { loadLibAv } from "./load-libav.ts";
import { copyIn, videoFrameOf, type OutputShape } from "./picture-copies.ts";
import type { Picture } from "./picture-decoder.ts";
import { PictureFilter } from "./picture-filter.ts";

/** Loads the library at once, so that the first picture need not wait for it. */
async function prepare(): Promise<{ libav: LibAv; filter: PictureFilter }> {
  const libav = await loadLibAv();
  const frame = await libav.av_frame_alloc();
  return { libav, filter: new PictureFilter(libav, frame) };
}

const prepared = prepare();
// Each answer tells of a failure; before the first message there is nobody to tell.
prepared.catch(() => {});

/** The newest run; what waits for an older one is passed over. */
let newest = 0;
/** What the pictures of the run are like. */
let shape: OutputShape = { width: 0, height: 0, rate: 0 };
/** Settles when the messages before are answered. */
let queue: Promise<void> = Promise.resolve();

/** Turns filtered pictures into VideoFrames, and frees them. */
async function toFrames(
  libav: LibAv,
  pictures: readonly Picture[],
): Promise<FilteredPicture[]> {
  const filtered: FilteredPicture[] = [];
  for (const { pointer, time } of pictures) {
    const frame = await videoFrameOf(libav, pointer, shape, time);
    await libav.av_frame_free_js(pointer);
    filtered.push({ frame, time });
  }
  return filtered;
}

/** Does what one message asks for; gives the pictures that came out. */
async function work(request: FilterRequest): Promise<FilteredPicture[]> {
  const { libav, filter } = await prepared;
  switch (request.type) {
    case "start":
      shape = request.shape;
      await filter.close();
      return [];
    case "finish":
      return toFrames(libav, await filter.finish());
    case "picture": {
      const pointer = await copyIn(libav, request.picture);
      const { time } = request;
      return toFrames(libav, await filter.add({ pointer, time }, shape));
    }
  }
}

/** Answers one message. */
async function answer(request: FilterRequest): Promise<void> {
  const buffer = request.type === "picture" ? request.picture.buffer : null;
  let pictures: readonly FilteredPicture[] = [];
  let error: FilterAnswer["error"] = null;
  try {
    if (request.run === newest) pictures = await work(request);
  } catch (cause) {
    error = toErrorData(cause);
  }
  const reply: FilterAnswer = { pictures, buffer, error };
  const frames = pictures.map(({ frame }) => frame);
  postMessage(reply, buffer ? [...frames, buffer] : frames);
}

addEventListener("message", ({ data }: MessageEvent<FilterRequest>) => {
  newest = data.run;
  queue = queue.then(() => answer(data));
});
