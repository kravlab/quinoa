// One open Playback session: the engine that plays its video and what can be
// done with it. Which video becomes the session is the player's business.
import type { AudioPreferenceMemory } from "./audio/audio-preference.ts";
import type { AudioSwitch } from "./audio/audio-switch.ts";
import { createSessionAudio } from "./audio/session-audio.ts";
import type { Feedback } from "./feedback.ts";
import type { PickedFile } from "./file-access.ts";
import { createValue, read, type Observable } from "./observable.ts";
import { openWithNewEngine, Superseded } from "./open-engine.ts";
import type { VideoState } from "./records.ts";
import {
  VideoOpenError,
  type EngineContainer,
  type Playback,
  type PlayerEngine,
} from "./player-engine.ts";
import type { Reporter } from "./reporter.ts";
import type { SessionToSave, SessionSaver } from "./session-saver.ts";
import type { PlaybackFailure, PlaybackSessionController } from "./session.ts";
import type { Sound } from "./sound.ts";
import { stepSpeed, type Speed } from "./speed.ts";
import type { SubtitleDecoding } from "./subtitles/decoding.ts";
import type { FontSizeMemory } from "./subtitles/font-size.ts";
import { createSessionTracks } from "./subtitles/session-tracks.ts";
import { createPopUp } from "./translation/pop-up.ts";
import type { TranslationSourceType } from "./translation/translation-source.ts";

/**
 * The session of the video that `engine` has opened from `file`; it owns the
 * engine, and gets another from `createEngine` to open the file again. Until it
 * is closed, its engine is played with what `sound` holds.
 */
export function createPlaybackSession({
  file,
  engine: openedEngine,
  createEngine,
  sound,
  subtitleDecoding,
  fontSizes,
  audioPreference,
  translationSourceTypes,
  reporter,
  start,
  createSaver,
}: {
  file: PickedFile;
  engine: PlayerEngine;
  createEngine: (file: PickedFile) => PlayerEngine;
  /** The volume and mute, which belong to the app. */
  sound: Observable<Sound>;
  subtitleDecoding: SubtitleDecoding;
  fontSizes: FontSizeMemory;
  audioPreference: AudioPreferenceMemory;
  translationSourceTypes: readonly TranslationSourceType[];
  reporter: Reporter;
  /** What is remembered of the video; null when nothing is. */
  start: VideoState | null;
  /** Gives what writes the state of the session (STORE-10, STORE-11). */
  createSaver: (session: SessionToSave) => SessionSaver;
}): PlaybackSessionController {
  let engine = openedEngine;
  /** The report of PLAY-19, which names the video (ERR-16). */
  const playFailed: PlaybackFailure = {
    code: "play.failed",
    params: { file: file.name },
  };
  /** What the session shows of its engine; a broken one changes it no more. */
  const playback = createValue<Playback>(read(engine.playback));
  const failure = createValue<PlaybackFailure | null>(null);
  /** Passes the engine's reports on until it reports an error. */
  const follow = () =>
    engine.playback.subscribe((reported) => {
      if (failure.get()) return;
      if (!reported.error) {
        playback.set(reported);
        return;
      }
      failure.set(playFailed);
      playback.set({ ...reported, paused: true });
      // The video MUST pause (PLAY-19), whatever the engine says it does.
      engine.pause();
      reporter.report(playFailed, reported.error.cause);
    });
  let unfollow = follow();

  /**
   * Moves within the video, whose end may not be known. A broken engine is left
   * alone: only the position the session reports moves, for Retry (PLAY-24).
   */
  const moveTo = (ms: number) => {
    const { durationMs } = playback.get();
    const timeMs = Math.max(0, Math.min(ms, durationMs ?? Infinity));
    if (!failure.get()) return engine.seekTo(timeMs);
    playback.set({ ...playback.get(), timeMs, ended: false });
  };

  /** Gives the current engine the volume and mute of the app. */
  const applySound = ({ volume, muted }: Sound) => {
    engine.setVolume(volume);
    engine.setMuted(muted);
  };
  // It applies the sound at once, and then every change of it.
  const unfollowSound = sound.subscribe(applySound);
  /** Where the UI last showed the picture; null before it did. */
  let container: EngineContainer | null = null;

  const speed = createValue<Speed>(start?.speed ?? 1);

  /**
   * Puts `next`, which has opened the file, in the place of the engine; `audio` is
   * the switch to its Audio track, null when it took none.
   */
  const swapIn = (next: PlayerEngine, audio: AudioSwitch | null) => {
    const { timeMs } = playback.get();
    unfollow();
    engine.close();
    engine = next;
    applySound(read(sound));
    engine.setSpeed(speed.get());
    if (container) engine.showIn(container);
    // Before following it, so that the session never reports another time.
    engine.seekTo(timeMs);
    sessionAudio.follow(engine);
    failure.set(null);
    unfollow = follow();
    if (audio) sessionAudio.switched(audio);
  };

  /** Cancels the Retry begun last; does nothing once that one has ended. */
  let retrying: AbortController | null = null;

  /** One for all that the session tells, so that the last message is shown. */
  const feedback = createValue<Feedback | null>(null);
  const sessionAudio = createSessionAudio({
    engine,
    failure,
    remembered: start?.audioTrack,
    audioPreference,
    feedback,
    reporter,
    onChange: () => void saver.save(),
  });
  // They follow the session's playback, which a Retry does not replace.
  const sessionTracks = createSessionTracks(
    {
      playback,
      subtitleDecoding,
      fontSizes,
      reporter,
      feedback,
      onChange: () => void saver.save(),
    },
    start && start.tracks,
  );

  // Before anyone sees the session (OPEN-10).
  engine.setSpeed(speed.get());
  if (start) moveTo(start.positionMs);
  const saver = createSaver({
    playback,
    state() {
      const { timeMs, ended } = playback.get();
      return {
        speed: speed.get(),
        // A video watched to its end opens at the start again (STORE-6).
        positionMs: ended ? 0 : timeMs,
        tracks: sessionTracks.trackStates(),
        ...sessionAudio.state(),
      };
    },
  });
  /** Moves to where the user wants to be, and saves that. */
  const seekTo = (ms: number) => {
    popUp.abandon();
    moveTo(ms);
    void saver.save();
  };
  /** Sets the speed that the user chose, and saves it if it is another one. */
  const changeSpeed = (next: Speed) => {
    if (next === speed.get()) return;
    speed.set(next);
    engine.setSpeed(next);
    void saver.save();
  };
  const popUp = createPopUp({
    playback,
    tracks: sessionTracks.tracks,
    sourceTypes: translationSourceTypes,
    reporter,
    // Not the user's seek, which closes the pop-up (POP-8).
    pauseAt(timeMs) {
      engine.pause();
      engine.seekTo(timeMs);
      // The write at the pause may hold a later time, where the engine stopped,
      // and no other follows the seek back (STORE-11).
      void saver.save();
    },
    resume: () => engine.play(),
  });

  return {
    session: {
      fileName: file.name,
      playback,
      speed,
      failure,
      audioTracks: sessionAudio.tracks,
      currentAudioTrack: sessionAudio.current,
      tracks: sessionTracks.tracks,
      encodingRequest: sessionTracks.encodingRequest,
      popUp: popUp.popUp,
      feedback,
      showIn(next) {
        container = next;
        engine.showIn(next);
      },
    },
    toggle() {
      // A broken engine cannot play; Retry comes first (PLAY-24).
      if (failure.get()) return;
      popUp.abandon();
      if (playback.get().paused) return engine.play();
      engine.pause();
    },
    stop() {
      if (!failure.get()) engine.pause();
      seekTo(0);
    },
    seekTo,
    seekStep: (ms) => seekTo(playback.get().timeMs + ms),
    moveToCue(move) {
      const target = sessionTracks.cueTarget(move);
      if (target !== null) seekTo(target);
    },
    setSpeed: changeSpeed,
    stepSpeed: (steps) => changeSpeed(stepSpeed(speed.get(), steps)),
    setAudioTrack: sessionAudio.setAudioTrack,
    nextAudioTrack: sessionAudio.nextAudioTrack,
    async retry() {
      if (!failure.get()) return;
      retrying?.abort(new Superseded());
      retrying = new AbortController();
      const { signal } = retrying;
      try {
        // All that the new engine needs is known.
        const alongside = () => Promise.resolve();
        const audioTrack = sessionAudio.forRetry;
        await openWithNewEngine(
          { createEngine, file, signal, alongside, audioTrack },
          swapIn,
        );
      } catch (cause) {
        if (signal.aborted) return;
        if (!(cause instanceof VideoOpenError)) throw cause;
        reporter.report(playFailed, cause);
      }
    },
    trackPlaces: sessionTracks.trackPlaces,
    loadWithVideo: sessionTracks.loadWithVideo,
    save: () => saver.save(),
    popUp,
    close() {
      retrying?.abort(new Superseded());
      // Before the tracks: a Word that goes with its track plays the video on.
      popUp.abandon();
      // While its tracks are still there.
      saver.close();
      sessionAudio.close();
      sessionTracks.close();
      unfollow();
      unfollowSound();
      engine.close();
    },
  };
}
