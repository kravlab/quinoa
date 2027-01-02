// The Audio tracks of one Playback session.
import type { Feedback } from "../feedback.ts";
import {
  createValue,
  read,
  type Observable,
  type Value,
} from "../observable.ts";
import type { PlayerEngine } from "../player-engine.ts";
import type { VideoState } from "../records.ts";
import type { Reporter } from "../reporter.ts";
import type { AudioPreferenceMemory } from "./audio-preference.ts";
import {
  audioTrackFailed,
  switchTo,
  type AudioSwitch,
} from "./audio-switch.ts";
import { audioTrackName, type AudioTrack } from "./audio-track.ts";

/** The Audio tracks as their Playback session sees them. */
export interface SessionAudio {
  /**
   * Those of the file in its order, also the ones that cannot be played; which of
   * them can may change with the engine.
   */
  readonly tracks: Observable<readonly AudioTrack[]>;
  /**
   * The number of the one that is heard; null while none is known. While playback
   * has failed it is the one that Retry puts in place.
   */
  readonly current: Observable<number | null>;
  /** Lets the Audio track of this number be heard and remembers it. */
  setAudioTrack(number: number): Promise<void>;
  /**
   * Does the same with the next one that can be played, and with the first after
   * the last. Does nothing when fewer than two can be played.
   */
  nextAudioTrack(): Promise<void>;
  /** What a Video state holds of the choice of the user. */
  state(): Pick<VideoState, "audioTrack">;
  /**
   * The one that Retry puts in place: the chosen one, or else the one heard before
   * playback failed; null when neither can be played.
   */
  forRetry(): AudioTrack | null;
  /**
   * Goes on with `next`, which has opened the same file. A switch still under way
   * in the engine before it changes and tells nothing any more.
   */
  follow(next: PlayerEngine): void;
  /**
   * Takes how the switch of a Retry has ended, once it is known whether playback
   * works. A failure is a Notice, unless playback has failed as well; a success
   * takes away the Notices about failures before it (ERR-6).
   */
  switched(done: AudioSwitch): void;
  /** Lets a switch under way change and tell nothing any more. */
  close(): void;
}

/** The Audio tracks of the video that `engine` has opened. */
export function createSessionAudio({
  engine: openedEngine,
  failure,
  remembered,
  audioPreference,
  feedback,
  reporter,
  onChange,
}: {
  engine: PlayerEngine;
  /** Holds something from when playback fails until Retry has succeeded. */
  failure: Observable<unknown>;
  /** The number of the one chosen for this video earlier, which may be gone. */
  remembered: number | undefined;
  /** Where what a chosen one is called goes. */
  audioPreference: AudioPreferenceMemory;
  /** Where the session says what it has changed. */
  feedback: Value<Feedback | null>;
  reporter: Reporter;
  /** Called after every choice of what a Video state holds (STORE-10). */
  onChange: () => void;
}): SessionAudio {
  let engine = openedEngine;
  const tracks = createValue(engine.audioTracks());
  /** Those of them that the engine can play. */
  const playable = () => tracks.get().filter((track) => track.playable);
  /** The number of the one that the user chose for this video last. */
  let chosen = remembered;
  /** The number of the one heard last while playback worked, if it ever did. */
  let heard = read(engine.currentAudioTrack);
  /** The switch asked for last; null once it has ended or counts no more. */
  let switching: { readonly track: AudioTrack } | null = null;
  const current = createValue<number | null>(null);

  /** The one that can be played with this number, if there is one. */
  const playableOf = (wanted: number | null | undefined) =>
    playable().find(({ number }) => number === wanted);
  /** The one that Retry puts in place. */
  const forRetry = () => playableOf(chosen) ?? playableOf(heard) ?? null;
  /** Brings `current` up to date. */
  const show = () => {
    if (read(failure)) {
      current.set(forRetry()?.number ?? null);
    } else {
      heard = read(engine.currentAudioTrack);
      current.set(heard);
    }
  };
  // Never ended: `failure` is the session's own, and both go together.
  failure.subscribe(show);
  let unfollow = engine.currentAudioTrack.subscribe(show);

  /** Takes away the Notices about failed switches (ERR-6). */
  const closeNotices = () => reporter.closeNotices("play.audio-track-failed");
  /** Reports how a switch has ended, as `SessionAudio.switched` says. */
  const switched = (done: AudioSwitch) => {
    if (!done.failure) return closeNotices();
    const report = audioTrackFailed(done.track);
    // One cause gives the user one message, which is that of the video then.
    if (read(failure)) reporter.logOnly(report, done.failure.cause);
    else reporter.report(report, done.failure.cause);
  };
  /** Keeps the choice of `track`, for this video and for the videos to come. */
  const remember = (track: AudioTrack) => {
    chosen = track.number;
    show();
    audioPreference.chosen(track);
    onChange();
  };
  /** Says that `track` is on (SUB-37). */
  const tell = (track: AudioTrack) =>
    feedback.set({
      code: "play.audio-track-changed",
      params: audioTrackName(track),
    });

  /** Lets `track` be heard. */
  const choose = async (track: AudioTrack) => {
    if (read(failure)) {
      // A broken engine is left alone: Retry puts it in place.
      switching = null;
      remember(track);
      return tell(track);
    }
    // During a switch it takes another one to stay with what is still heard.
    if (!switching && track.number === read(engine.currentAudioTrack)) {
      return remember(track);
    }
    const request = { track };
    switching = request;
    const done = await switchTo(engine, track);
    // The engine resolves an overtaken switch as well.
    if (switching !== request) return;
    switching = null;
    switched(done);
    if (done.failure) return;
    remember(track);
    tell(track);
  };

  return {
    tracks,
    current,
    async setAudioTrack(number) {
      const track = playableOf(number);
      if (track) await choose(track);
    },
    async nextAudioTrack() {
      const choices = playable();
      if (choices.length < 2) return;
      // Two quick presses move two on. Without a place it begins with the first.
      const pending = read(failure) ? null : switching;
      const from = pending?.track.number ?? current.get();
      const place = choices.findIndex(({ number }) => number === from);
      await choose(choices[(place + 1) % choices.length]);
    },
    state: () => (chosen === undefined ? {} : { audioTrack: chosen }),
    forRetry,
    follow(next) {
      unfollow();
      switching = null;
      engine = next;
      tracks.set(engine.audioTracks());
      unfollow = engine.currentAudioTrack.subscribe(show);
    },
    switched,
    close() {
      unfollow();
      switching = null;
      closeNotices();
    },
  };
}
