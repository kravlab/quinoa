// Which Audio track of a fixture is heard in the open video: its Audio tracks are
// different tones (QA-24). The function runs in the page and uses nothing but Web
// Audio, as it also has to run in Chrome on Android.
import type { Page } from "@playwright/test";

/** The tones of the Audio tracks 1 and 2 of the fixtures, in Hz. */
export type Tone = 440 | 1760;

/** How long to wait for a sound before giving up. */
const SOUND_WITHIN_MS = 3_000;

/**
 * The tone that the open video lets be heard from now on. The video has to play,
 * after the user has done something in the page, without which the browser gives
 * no sound to read; it rejects when no sound comes.
 */
export const heardTone = (page: Page): Promise<Tone> =>
  page.locator("video").evaluate(async (video: HTMLVideoElement, withinMs) => {
    /** An element gives only one source, so its reader stays with it. */
    const listened = video as HTMLVideoElement & {
      reader?: { context: AudioContext; analyser: AnalyserNode };
    };
    if (!listened.reader) {
      const context = new AudioContext();
      // Without smoothing, nothing of an earlier sound stays in what is read.
      const analyser = new AnalyserNode(context, {
        fftSize: 4096,
        smoothingTimeConstant: 0,
      });
      context
        .createMediaElementSource(video)
        .connect(analyser)
        .connect(context.destination);
      listened.reader = { context, analyser };
    }
    const { context, analyser } = listened.reader;
    // Not awaited: it would never settle if the browser refused.
    void context.resume();

    const levels = new Float32Array(analyser.frequencyBinCount);
    // From then on the analyser holds nothing older than this call.
    const freshFrom =
      context.currentTime + analyser.fftSize / context.sampleRate;
    const giveUpAt = performance.now() + withinMs;
    while (performance.now() < giveUpAt) {
      await new Promise(requestAnimationFrame);
      if (context.currentTime < freshFrom) continue;
      analyser.getFloatFrequencyData(levels);
      let loudest = 0;
      levels.forEach((level, at) => {
        if (level > levels[loudest]!) loudest = at;
      });
      // In decibels: silence is far below, the tones of the fixtures far above.
      if (levels[loudest]! > -60) {
        const hz = (loudest * context.sampleRate) / analyser.fftSize;
        // Halfway between the two on the scale the ear has.
        return hz < 880 ? 440 : 1760;
      }
    }
    throw new Error(
      `No sound of the video was heard within ${withinMs} ms (paused: ` +
        `${video.paused}, ended: ${video.ended}, audio: ${context.state}).`,
    );
  }, SOUND_WITHIN_MS);
