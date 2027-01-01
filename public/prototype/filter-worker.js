// THROWAWAY PROTOTYPE. A filter Worker: it deinterlaces and scales with a
// libav.js of its own, while the first Worker goes on reading and decoding.
//
// Each message names its run. It starts one (`size`), brings a picture
// (`picture`), or asks for the rest (`finish`), and gets exactly one answer.
import LibAV from "./lib/libav-6.11.9.0.2-oldvideo.mjs";

import { PictureFilter } from "./filters.js";
import { copyIn, videoFrameOf } from "./pictures.js";

/** Loads the library at once, so that the first picture need not wait for it. */
async function prepare() {
  const libav = await LibAV.LibAV({ noworker: true });
  await libav.av_log_set_level(libav.AV_LOG_FATAL);
  const frame = await libav.av_frame_alloc();
  return { libav, filter: new PictureFilter(libav, frame) };
}

const prepared = prepare();

/** The newest run; what waits for an older one is passed over. */
let newest;
/** The size of the pictures that go out; undefined between two runs. */
let size;
let queue = prepared;

/** Turns filtered frames into VideoFrames, each with its time. */
async function toVideoFrames(libav, frames) {
  const pictures = [];
  for (const { pointer, time } of frames) {
    const frame = await videoFrameOf(libav, pointer, size, time);
    await libav.av_frame_free_js(pointer);
    pictures.push({ frame, time });
  }
  return pictures;
}

/** Does what one message asks for; gives the pictures that came out. */
async function work(message) {
  const { libav, filter } = await prepared;
  if (message.type === "start") {
    size = message.size;
    await filter.close();
    return [];
  }
  if (message.type === "finish") {
    return toVideoFrames(libav, await filter.finish());
  }
  const { time, picture } = message;
  const pointer = await copyIn(libav, picture);
  return toVideoFrames(libav, await filter.add([{ pointer, time }], size));
}

/** Answers one message. */
async function answer(message) {
  const { run, type, picture } = message;
  const reply = { run, type, buffer: picture?.buffer, pictures: [], busy: 0 };
  try {
    if (run === newest) {
      await prepared;
      const start = performance.now();
      reply.pictures = await work(message);
      reply.busy = performance.now() - start;
    }
  } catch (error) {
    reply.error = error?.stack ?? String(error?.message ?? error);
  }
  const transfer = reply.pictures.map(({ frame }) => frame);
  if (reply.buffer) transfer.push(reply.buffer);
  postMessage(reply, transfer);
}

onmessage = ({ data }) => {
  newest = data.run;
  queue = queue.then(
    () => answer(data),
    () => answer(data),
  );
};
