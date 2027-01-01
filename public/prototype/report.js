// THROWAWAY PROTOTYPE. The results as plain text, for the page and to copy. They
// never name the file.

const STAGE_NAMES = {
  read: "read",
  demux: "demux",
  decodeVideo: "decode video",
  deinterlace: "deinterlace+scale",
  decodeAudio: "decode audio+downmix",
  encode: "encode (calls and waits)",
  mux: "mux",
};

const number = (value, digits = 2) =>
  Number.isFinite(value) ? value.toFixed(digits) : "?";

/** The share of each stage in the wall time; the rest is appending and waits. */
function shares({ stages, milliseconds }) {
  const share = (value) => `${number((100 * value) / milliseconds, 0)}%`;
  const known = Object.values(stages).reduce((sum, value) => sum + value, 0);
  return [
    ...Object.entries(STAGE_NAMES).map(
      ([stage, name]) => `${name} ${share(stages[stage])}`,
    ),
    `append and other ${share(milliseconds - known)}`,
  ].join(", ");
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

/** What the device encodes to. */
export function describeChoice(choice) {
  const sound = choice.audio ? choice.audio.label : "no sound";
  return `${choice.video.label}, ${choice.width}x${choice.height}; ${sound}`;
}

/** The result of the measurement, as lines. */
export function describeMeasurement({ resolutions, hidden }) {
  const lines = resolutions.flatMap((resolution) => [
    `Measure ${resolution.name} ${resolution.size} (${resolution.encoder}):`,
    ...resolution.runs.map(
      (run, index) =>
        `  run ${index + 1}: ${number(run.speed)}x (${number(run.seconds, 1)} s in ${number(run.milliseconds / 1000)} s); ${shares(run)}`,
    ),
    `  slowest ${number(resolution.slowest)}x, median ${number(resolution.median)}x`,
  ]);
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
