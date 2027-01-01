// THROWAWAY PROTOTYPE. The results as plain text, for the page and to copy. They
// never name the file.

/** Keeps the results of one version of the prototype apart from the others. */
const VERSION =
  "Version 3: read-ahead, one or two filter Workers, one field when lowered";

/** The stages of the first Worker, which does them one after another. */
const STAGE_NAMES = {
  read: "wait for file",
  demux: "demux",
  decodeVideo: "decode video",
  decodeAudio: "decode audio+downmix",
  copy: "copy pictures",
  wait: "wait for filter Workers",
  encode: "encode (calls and waits)",
  mux: "mux",
};

/** The stages that are the work of one filter Worker each. */
const FILTER_STAGES = ["filter1", "filter2"];

const number = (value, digits = 2) =>
  Number.isFinite(value) ? value.toFixed(digits) : "?";

/** `value` as a share of the wall time of a run. */
const share = (value, { milliseconds }) =>
  `${number((100 * value) / milliseconds, 0)}%`;

/**
 * The share of each stage of the first Worker in the wall time. They add up to
 * all of it, as the rest is given too: appending and waits.
 */
function shares(run) {
  const { stages, milliseconds } = run;
  const names = Object.entries(STAGE_NAMES);
  const known = names.reduce((sum, [stage]) => sum + stages[stage], 0);
  return [
    ...names.map(([stage, name]) => `${name} ${share(stages[stage], run)}`),
    `append and other ${share(milliseconds - known, run)}`,
  ].join(", ");
}

/** Reads of the file, as their record in file-reader.js gives them. */
function describeReads({ blocks, bytes, milliseconds }) {
  const megabytes = bytes / 1e6;
  return `${blocks} blocks of ${number(megabytes / blocks, 1)} MB, ${number(milliseconds / blocks, 0)} ms each, ${number(megabytes / (milliseconds / 1000), 1)} MB/s`;
}

/** The busy share of each of the `filterWorkers` that were at work in a run. */
function describeFilters(run, filterWorkers) {
  return FILTER_STAGES.slice(0, filterWorkers)
    .map((stage, index) => {
      const busy = share(run.stages[stage], run);
      return `filter Worker ${index + 1} (deinterlace+scale) busy ${busy}`;
    })
    .join(", ");
}

/** One run of the measurement with so many `filterWorkers`, as lines. */
function describeRun(run, index, filterWorkers) {
  return [
    `  run ${index + 1}: ${number(run.speed)}x (${number(run.seconds, 1)} s in ${number(run.milliseconds / 1000)} s); ${shares(run)}`,
    `    at the same time: ${describeFilters(run, filterWorkers)}; file reads ${describeReads(run.reads)}`,
  ];
}

/** What was put in. */
export function describeInput(info) {
  const [across, down] = info.aspect;
  const shape = (info.width * across) / (info.height * down);
  const sound = info.audio ? `${info.audio} ${info.channels} ch` : "no sound";
  return [
    `${info.video} ${info.width}x${info.height}`,
    `shape ${number(shape)}`,
    `${number(info.fps, 2)} fps`,
    info.interlaced ? "interlaced" : "progressive",
    sound,
    `${number(info.duration, 1)} s`,
    `${number(info.size / 1e6, 1)} MB`,
  ].join(", ");
}

/** The size that the device encodes. */
export function describeSize({ width, height, oneField }) {
  return `${width}x${height}${oneField ? " (one field)" : ""}`;
}

/** What the device encodes to. */
export function describeChoice(choice) {
  const sound = choice.audio ? choice.audio.label : "no sound";
  return `${choice.video.label}, ${describeSize(choice)}; ${sound}`;
}

/** The result of the measurement, as lines. */
export function describeMeasurement({ variants, fileReads, hidden }) {
  const lines = [
    "The shares of a run are those of the first Worker and add up to 100%. What",
    "stands under it ran at the same time. The busy Worker sees the end of a file",
    "read late, so reads in a run look slower than the access by itself.",
    `File access by itself: ${describeReads(fileReads)}`,
    ...variants.flatMap(({ runs, filterWorkers, ...variant }) => [
      `Measure ${variant.name}: ${variant.size} (${variant.encoder})`,
      ...runs.flatMap((run, index) => describeRun(run, index, filterWorkers)),
      `  slowest ${number(variant.slowest)}x, median ${number(variant.median)}x`,
    ]),
  ];
  if (hidden) lines.push("  The page was hidden meanwhile: not valid.");
  return lines;
}

/** The result of the watch test, as lines. */
export function describeWatch(result) {
  const { stops, frames } = result;
  return [
    `Watch test at speed ${result.speed}, ${result.resolution} resolution:`,
    `  played ${number(result.reached, 1)} s in ${number(result.wall, 1)} s, started after ${number(result.startDelay)} s`,
    `  stops ${stops.count} (${number(stops.seconds)} s), dropped frames ${frames.dropped} of ${frames.total}`,
    ...(result.gaveUp ? ["  given up: too slow"] : []),
    ...(result.hidden ? ["  The page was hidden meanwhile: not valid."] : []),
  ];
}

/** Everything in one block of text. */
export function fullReport({ player, measurement, watched, errors }) {
  const { info, choice } = player;
  const refused = [
    ...(choice?.video.refused ?? []),
    ...(choice?.audio?.refused ?? []),
  ];
  return [
    "Quinoa video conversion prototype",
    VERSION,
    `Browser: ${navigator.userAgent}`,
    `Cores: ${navigator.hardwareConcurrency}, memory: ${navigator.deviceMemory ?? "?"} GB, isolated: ${crossOriginIsolated}`,
    `Input: ${info ? describeInput(info) : "none"}`,
    `Output: ${choice ? describeChoice(choice) : "none"}`,
    `Refused encoders: ${refused.join("; ") || "none"}`,
    ...(measurement ? describeMeasurement(measurement) : ["Measure: not run"]),
    ...(watched ? describeWatch(watched) : ["Watch test: not run"]),
    `Errors: ${errors.length === 0 ? "none" : ""}`,
    ...errors.map((error) => `  ${error}`),
  ].join("\n");
}
