// THROWAWAY PROTOTYPE. The two trials that answer the question: how fast the
// device converts, and whether it can be watched at speed 2.
import { fileSpeed } from "./file-reader.js";
import { describeSize } from "./report.js";

/** Longest stretch of a picked file that a trial takes, in seconds. */
const LONGEST = 60;

const RUNS = 3;

/** The speed and the resolution of the watch test. */
const WATCH_SPEED = 2;
const WATCH_SCALE = 0.5;

/** A watch test that takes this many times its length is given up. */
const GIVE_UP_AFTER = 8;

/** What the measurement compares, by the names in the report. */
const VARIANTS = [
  { name: "full, 1 filter Worker", scale: 1, filterWorkers: 1 },
  { name: "full, 2 filter Workers", scale: 1, filterWorkers: 2 },
  { name: "lowered", scale: 0.5, filterWorkers: 1 },
];

/** Keeps the screen on while `work` runs, where the browser can. */
async function awake(work) {
  const lock = await navigator.wakeLock?.request("screen").catch(() => null);
  let hidden = document.hidden;
  const watch = () => {
    hidden ||= document.hidden;
  };
  document.addEventListener("visibilitychange", watch);
  try {
    return { ...(await work()), hidden };
  } finally {
    document.removeEventListener("visibilitychange", watch);
    await lock?.release();
  }
}

/** Seconds of the file that a trial takes. */
function lengthOf(player) {
  return Math.min(LONGEST, player.info.duration);
}

/**
 * Converts as fast as the device can, up to the SourceBuffers, with playback
 * paused: every variant three times. Reading the file is measured by itself
 * afterwards, when nothing else runs. `onStep` hears what runs.
 */
export function measure(player, onStep) {
  return awake(async () => {
    const before = player.scale;
    const until = lengthOf(player);
    const variants = [];
    player.video.pause();
    for (const { name, scale, filterWorkers } of VARIANTS) {
      player.scale = scale;
      const runs = [];
      for (let run = 1; run <= RUNS; run++) {
        onStep(`Measuring ${name}, run ${run} of ${RUNS}`);
        const result = await player.convert({
          from: 0,
          until,
          unlimited: true,
          filterWorkers,
        });
        if (!result) throw new Error("The measurement was interrupted");
        const { converted, milliseconds, stages, reads } = result;
        runs.push({
          speed: converted / (milliseconds / 1000),
          seconds: converted,
          milliseconds,
          stages,
          reads,
        });
      }
      const speeds = runs.map(({ speed }) => speed).sort((a, b) => a - b);
      const { video } = player.choice;
      variants.push({
        name,
        filterWorkers,
        size: describeSize(player.choice),
        encoder: video.label,
        runs,
        slowest: speeds[0],
        median: speeds[Math.floor(speeds.length / 2)],
      });
    }
    onStep("Measuring the access to the file");
    const fileReads = await fileSpeed(player.blob);
    player.scale = before;
    await player.restart(0);
    return { variants, fileReads };
  });
}

/**
 * Plays from the start at speed 2 and lowered resolution to the end, and counts
 * stops and dropped frames. Call it from a tap, as the sound is on.
 */
export function watch(player, onStep) {
  return awake(async () => {
    const { video } = player;
    const until = lengthOf(player);
    player.scale = WATCH_SCALE;
    video.playbackRate = WATCH_SPEED;
    const start = performance.now();
    await player.restart(0);
    const playing = new Promise((resolve) => {
      video.addEventListener("playing", resolve, { once: true });
    });
    await video.play();
    await playing;
    const startDelay = (performance.now() - start) / 1000;
    player.resetNumbers();
    const begin = performance.now();
    const limit = (until / WATCH_SPEED) * GIVE_UP_AFTER * 1000;
    let gaveUp = false;
    while (!video.ended && video.currentTime < until - 0.05 && !gaveUp) {
      onStep(`Watching at ${video.currentTime.toFixed(1)} s`);
      await new Promise((resolve) => setTimeout(resolve, 200));
      gaveUp = performance.now() - begin > limit;
    }
    const wall = (performance.now() - begin) / 1000;
    const reached = video.currentTime;
    video.pause();
    return {
      startDelay,
      wall,
      reached,
      gaveUp,
      stops: { ...player.stops },
      frames: player.frames,
      speed: WATCH_SPEED,
      resolution: "lowered",
    };
  });
}
