// The one Playback session and the policy of opening a video (OPEN-1 to OPEN-7).
import { chooseAudioTrack } from "./audio/audio-choice.ts";
import type { AudioPreferenceMemory } from "./audio/audio-preference.ts";
import { audioTrackFailed, type AudioSwitch } from "./audio/audio-switch.ts";
import type { Report } from "./codes.ts";
import type { PickedFile } from "./file-access.ts";
import { createValue, type Observable } from "./observable.ts";
import type { OldFormatsPlayerEvents } from "./old-formats.ts";
import { openWithNewEngine, Superseded } from "./open-engine.ts";
import { createPlaybackSession } from "./playback-session.ts";
import { VideoOpenError, type PlayerEngine } from "./player-engine.ts";
import type { Reporter } from "./reporter.ts";
import type {
  PlaybackSession,
  PlaybackSessionControls,
  PlaybackSessionController,
} from "./session.ts";
import type { Sound } from "./sound.ts";
import type { SubtitleDecoding } from "./subtitles/decoding.ts";
import type { FontSizeMemory } from "./subtitles/font-size.ts";
import { findSameNameSrt } from "./subtitles/same-name.ts";
import type { TranslationSourceType } from "./translation/translation-source.ts";
import { untilAborted } from "./until-aborted.ts";
import { isVideoFile } from "./video-files.ts";
import type { FoundVideo, VideoStates } from "./video-states.ts";

export type { PlaybackSession };

/** Why the last video did not open. */
export type OpenFailure = Extract<
  Report,
  { code: "open.video-cannot-open" | "open.needs-decoder" }
>;

/** What the UI can follow about playing videos. */
export interface Player {
  /** null while no video is open. */
  readonly playbackSession: Observable<PlaybackSession | null>;
  /** What the empty video area shows (ERR-4): null once a video has opened. */
  readonly openFailure: Observable<OpenFailure | null>;
  /** The volume and mute that every video is played with (PLAY-26). */
  readonly sound: Observable<Sound>;
}

/** The player together with what only the commands may do. */
export interface PlayerController {
  readonly player: Player;
  /**
   * Opens the video among the files of one pick, then loads the SRT file of its
   * name as Track 1 (OPEN-3).
   */
  open(files: readonly PickedFile[]): Promise<void>;
  /** The open Playback session for the commands; null while no video is open. */
  current(): PlaybackSessionControls | null;
  /**
   * Takes back what the empty video area says about a missing decoder, which is
   * there now (ERR-4).
   */
  decoderArrived(): void;
}

/** What is said about a video file that did not open. */
const openFailureOf = (
  { name: file }: PickedFile,
  { reason }: VideoOpenError,
): OpenFailure =>
  reason === "needs-decoder"
    ? { code: "open.needs-decoder", params: { file } }
    : { code: "open.video-cannot-open", params: { file, reason } };

/** A player without a Playback session. */
export function createPlayer({
  createEngine,
  sound,
  subtitleDecoding,
  fontSizes,
  audioPreference,
  translationSourceTypes,
  reporter,
  videoStates,
  oldFormats,
}: {
  createEngine: (file: PickedFile) => PlayerEngine;
  /** The volume and mute, which belong to the App settings. */
  sound: Observable<Sound>;
  subtitleDecoding: SubtitleDecoding;
  fontSizes: FontSizeMemory;
  audioPreference: AudioPreferenceMemory;
  translationSourceTypes: readonly TranslationSourceType[];
  reporter: Reporter;
  /** What is remembered of the videos, and what saves the open one. */
  videoStates: VideoStates;
  /** Learns of the videos that need the decoder of old formats. */
  oldFormats: OldFormatsPlayerEvents;
}): PlayerController {
  const playbackSession = createValue<PlaybackSession | null>(null);
  const openFailure = createValue<OpenFailure | null>(null);
  /** The open Playback session. */
  let current: PlaybackSessionController | null = null;
  /** Cancels the opening begun last; does nothing once that one has ended. */
  let opening: AbortController | null = null;

  return {
    player: { playbackSession, openFailure, sound },
    current: () => current,
    decoderArrived() {
      if (openFailure.get()?.code === "open.needs-decoder") {
        openFailure.set(null);
      }
    },
    async open(files) {
      // The user closed the dialog.
      if (files.length === 0) return;
      // Every pick gives up a video still loading, also one that opens nothing:
      // that video would take away the Notice about this pick unread (ERR-6).
      opening?.abort(new Superseded());
      oldFormats.picked();
      const [video, ...moreVideos] = files.filter(({ name }) =>
        isVideoFile(name),
      );
      if (!video || moreVideos.length > 0) {
        reporter.report({ code: "open.no-single-video", params: {} });
        return;
      }
      const subtitles = findSameNameSrt(video.name, files);
      const names = files
        .filter((file) => file !== video && file !== subtitles)
        .map(({ name }) => name);
      if (names.length > 0) {
        reporter.report({ code: "open.files-ignored", params: { names } });
      }
      opening = new AbortController();
      const { signal } = opening;
      /** Makes the video that `engine` has opened the Playback session. */
      const adopt = (
        engine: PlayerEngine,
        audio: AudioSwitch | null,
        found: FoundVideo,
      ) => {
        const previous = current;
        const next = createPlaybackSession({
          file: video,
          engine,
          createEngine,
          // The session starts with what the sound is now, which may have
          // changed while the video loaded.
          sound,
          subtitleDecoding,
          fontSizes,
          audioPreference,
          translationSourceTypes,
          reporter,
          start: found.start(),
          createSaver: (session) => found.createSaver(session),
        });
        current = next;
        // Its tracks take away the Notices about them. The new SRT file is not
        // read yet, so the Notices about it are still to come. It is closed before
        // anyone sees the new session: its last write may be to the same Video
        // state, and must not come after one of the new session.
        previous?.close();
        playbackSession.set(next.session);
        // A video is open now, so what kept one from opening is gone (ERR-6).
        openFailure.set(null);
        reporter.closeNotices("open.no-single-video");
        reporter.closeNotices("open.video-cannot-open");
        reporter.closeNotices("open.needs-decoder");
        reporter.closeNotices("open.state-unavailable");
        if (found.failure) {
          reporter.report(
            { code: "open.state-unavailable", params: { file: video.name } },
            found.failure.cause,
          );
        }
        // The video plays all the same, so the user is told nothing.
        if (audio?.failure) {
          reporter.logOnly(audioTrackFailed(audio.track), audio.failure.cause);
        }
        oldFormats.opened(next, engine.audioTracks());
        return next;
      };
      /** The session of this pick; null when its video does not open. */
      let opened: PlaybackSessionController | null = null;
      try {
        opened = await openWithNewEngine(
          {
            createEngine,
            file: video,
            signal,
            // Reading or storing may hang, which must not keep a newer pick from
            // taking over (OPEN-9 allows no timeout).
            alongside: () => untilAborted(videoStates.find(video), signal),
            audioTrack: (engine, found) =>
              chooseAudioTrack(
                engine.audioTracks(),
                found.start()?.audioTrack,
                audioPreference.current(),
              ),
          },
          adopt,
        );
      } catch (cause) {
        if (signal.aborted) return;
        if (!(cause instanceof VideoOpenError)) throw cause;
        const failure = openFailureOf(video, cause);
        reporter.report(failure, cause);
        if (failure.code === "open.needs-decoder") oldFormats.refused(files);
        // The video area is empty, so it says why (ERR-4).
        if (!current) openFailure.set(failure);
      }
      // Only for a video that has opened (OPEN-7); it is playable by now. Out of
      // the `try`, so that a bug here is not taken for a cancelled opening.
      if (subtitles) await opened?.loadWithVideo(subtitles);
    },
  };
}
