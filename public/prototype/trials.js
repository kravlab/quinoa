// THROWAWAY PROTOTYPE. The two trials that answer the question: how fast the
// device converts, and whether it can be watched at speed 2.

/** Longest stretch of a picked file that a trial takes, in seconds. */
const LONGEST = 60;

const RUNS = 3;

/** The speed and the resolution of the watch test. */
const WATCH_SPEED = 2;
const WATCH_SCALE = 0.5;

/** A watch test that takes this many times its length is given up. */
const GIVE_UP_AFTER = 8;

/** The names of the two resolutions. */
export const SCALE_NAMES = { 1: "full", 0.5: "half" };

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
 * paused: every resolution three times. `onStep` hears what runs.
 */
export function measure(player, onStep) {
  return awake(async () => {
    const before = player.scale;
    const until = lengthOf(player);
    const resolutions = [];
    player.video.pause();
    for (const scale of [1, 0.5]) {
      player.scale = scale;
      const runs = [];
      for (let run = 1; run <= RUNS; run++) {
        onStep(`Measuring ${SCALE_NAMES[scale]}, run ${run} of ${RUNS}`);
        const result = await player.convert({ from: 0, until, unlimited: true });
        if (!result) throw new Error("The measurement was interrupted");
        const { converted, milliseconds, stages } = result;
        runs.push({
          speed: converted / (milliseconds / 1000),
          seconds: converted,
          milliseconds,
          stages,
        });
      }
      const speeds = runs.map(({ speed }) => speed).sort((a, b) => a - b);
      const { width, height, video } = player.choice;
      resolutions.push({
        name: SCALE_NAMES[scale],
        size: `${width}x${height}`,
        encoder: video.label,
        runs,
        slowest: speeds[0],
        median: speeds[Math.floor(speeds.length / 2)],
      });
    }
    player.scale = before;
    await player.restart(0);
    return { resolutions };
  });
}

/**
 * Plays from the start at speed 2 and half resolution to the end, and counts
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
      resolution: SCALE_NAMES[WATCH_SCALE],
    };
  });
}
