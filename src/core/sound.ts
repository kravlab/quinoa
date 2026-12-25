// The volume and mute of the app: one for every video (PLAY-26).

/** How loud videos are played. */
export interface Sound {
  /** From 0 to 1; kept while muted. */
  readonly volume: number;
  readonly muted: boolean;
}

/** What holds until the App settings hold a volume (PLAY-21). */
export const DEFAULT_SOUND: Sound = { volume: 1, muted: false };

/** How much one press of a volume key changes the volume (PLAY-23). */
export const VOLUME_STEP = 0.05;

/** How many such steps make up the full volume. */
const STEPS_PER_FULL_VOLUME = Math.round(1 / VOLUME_STEP);

/** `volume` moved into the range from 0 to 1. */
const clampVolume = (volume: number) => Math.max(0, Math.min(volume, 1));

/**
 * The sound after the volume changed by `delta`, clamped to 0..1 and rounded to
 * the step. A step up unmutes (PLAY-23).
 */
export function stepVolume(sound: Sound, delta: number): Sound {
  // Counted in whole steps and divided once, so that no floating point noise
  // like 0.15000000000000002 builds up.
  const steps = Math.round((sound.volume + delta) * STEPS_PER_FULL_VOLUME);
  return {
    volume: clampVolume(steps / STEPS_PER_FULL_VOLUME),
    muted: sound.muted && delta <= 0,
  };
}

/** The sound a volume chosen with the volume control gives (PLAY-26). */
export function setVolume(volume: number): Sound {
  return { volume: clampVolume(volume), muted: false };
}

/**
 * The mute turned on, or off again. It says nothing about the volume, which the
 * user has not chosen by this (PLAY-21).
 */
export function toggleMute({ muted }: Sound): Pick<Sound, "muted"> {
  return { muted: !muted };
}
