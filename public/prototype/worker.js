// THROWAWAY PROTOTYPE. The Worker that converts: it opens a file, and turns the
// stretch that the page asks for into fragments for Media Source Extensions.
import LibAV from "./lib/libav-6.11.9.0.2-oldvideo.mjs";

import { chooseAudio, chooseVideo } from "./codecs.js";
import { Conversion } from "./conversion.js";
import { FilterTeam } from "./filter-team.js";
import { fieldSize } from "./picture-flow.js";
import { Source } from "./source.js";
import { collectWrite } from "./track-output.js";

/** Seconds converted ahead of the position while watching. */
const AHEAD_SECONDS = 30;

/**
 * Milliseconds by stage, since the last conversion started. All but the last two
 * are those of this Worker, one after another: `read` is the wait for the file,
 * `copy` hands pictures on, `wait` is the wait for the filter Workers. `filter1`
 * and `filter2` are the work of each of those, which runs at the same time.
 */
const stages = {
  read: 0,
  demux: 0,
  decodeVideo: 0,
  decodeAudio: 0,
  copy: 0,
  wait: 0,
  encode: 0,
  mux: 0,
  filter1: 0,
  filter2: 0,
};

/** They load their libraries while the first file is opened. */
const team = new FilterTeam(stages);

let libav;
let source;
let info;
/** What the page said of this device and of the codecs to keep to. */
let device;
/** The choices of encoders made so far, by size of the picture. */
const choices = new Map();

/** The newest request; the one before stops when it sees another here. */
let newest;
let conversion;
let running = Promise.resolve();

/** Where playback stands, and who waits for it to move on. */
let position = 0;
let wake = () => {};

/** Stops what runs, and resolves when it is over. */
function stop() {
  newest = undefined;
  if (conversion) conversion.cancelled = true;
  wake();
  return running;
}

/** Opens a file in place of the one before. */
async function open({ blob, playable, only }) {
  await stop();
  if (!libav) {
    libav = await LibAV.LibAV({ noworker: true });
    await libav.av_log_set_level(libav.AV_LOG_FATAL);
    libav.onwrite = collectWrite;
  }
  await source?.close();
  choices.clear();
  device = { playable, only };
  source = new Source(libav, blob, stages);
  info = await source.open();
  postMessage({ type: "opened", info });
}

/**
 * The size and the encoders at `scale`, chosen once for every size. Interlaced
 * pictures are lowered to one field, which keeps the width.
 */
async function choose(scale) {
  const even = (length) => Math.max(2, 2 * Math.round((length * scale) / 2));
  const oneField = scale < 1 && info.interlaced;
  const size = oneField
    ? fieldSize(info.width, info.height)
    : { width: even(info.width), height: even(info.height) };
  const key = `${size.width}x${size.height}`;
  if (!choices.has(key)) {
    const { playable, only } = device;
    const { fps } = info;
    choices.set(key, {
      video: await chooseVideo({ ...size, fps, playable, only: only.video }),
      audio:
        info.audio && (await chooseAudio({ playable, only: only.audio })),
    });
  }
  // The shape of a pixel makes up for the missing field, and for the rounding.
  const [across, down] = info.aspect;
  const aspect = [
    across * info.width * size.height,
    down * info.height * size.width,
  ];
  return { size, oneField, aspect, ...choices.get(key) };
}

/** Waits while enough is converted ahead of the position. */
async function holdBack(held) {
  while (
    !held.cancelled &&
    !newest.unlimited &&
    (held.video.writtenTo ?? 0) - position > AHEAD_SECONDS
  ) {
    await new Promise((resolve) => {
      wake = resolve;
    });
  }
}

/** Runs the conversion that `message` asks for. */
async function convert(message) {
  const output = await choose(message.scale);
  if (newest !== message) return;
  for (const stage of Object.keys(stages)) stages[stage] = 0;
  source.reader.resetReads();
  const shown = (choice) =>
    choice && {
      mime: choice.mime,
      label: choice.label,
      refused: choice.refused,
    };
  postMessage({
    type: "started",
    session: message.session,
    video: shown(output.video),
    audio: shown(output.audio),
    ...output.size,
    oneField: output.oneField,
  });
  const { filterWorkers } = message;
  const input = { libav, source, info, team, filterWorkers, stages };
  conversion = new Conversion(message, input, output, holdBack);
  await conversion.run();
}

/** Has the page show an error. */
function report(error, session) {
  const text = error?.stack ?? String(error?.message ?? error);
  postMessage({ type: "error", session, text });
}

/** Starts a conversion once the one before has stopped. */
function start(message) {
  const before = stop();
  newest = message;
  position = message.from;
  running = before.then(async () => {
    if (newest !== message) return;
    try {
      await convert(message);
    } catch (error) {
      report(error, message.session);
    }
  });
}

onmessage = async ({ data }) => {
  try {
    if (data.type === "open") await open(data);
    if (data.type === "convert") start(data);
    if (data.type === "position") {
      position = data.time;
      wake();
    }
  } catch (error) {
    report(error);
  }
};
