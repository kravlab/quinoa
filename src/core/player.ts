// The one Playback session, the sound of the app, and the policy of opening a
// video (OPEN-1 to OPEN-7).
import type { Report } from "./codes.ts";
import type { PickedFile } from "./file-access.ts";
import type { Notices } from "./notices.ts";
import { createValue, type Observable } from "./observable.ts";
import { openWithNewEngine, Superseded } from "./open-engine.ts";
import {
  createPlaybackSession,
  type PlaybackSession,
  type PlaybackSessionControls,
  type PlaybackSessionController,
} from "./playback-session.ts";
import { VideoOpenError, type PlayerEngine } from "./player-engine.ts";
import type { Reporter } from "./reporter.ts";
import { DEFAULT_SOUND, type Sound } from "./sound.ts";
import type { SubtitleDecoding } from "./subtitles/decoding.ts";
import { findSameNameSrt } from "./subtitles/same-name.ts";
import type { TranslationSourceType } from "./translation/translation-source.ts";
import { isVideoFile } from "./video-files.ts";

export type { PlaybackSession };

/** Why the last video did not open. */
export type OpenFailure = Extract<Report, { code: "open.video-cannot-open" }>;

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
   * Replaces the sound with what `change` makes of it, also while no video is
   * open; the engine of the open one gets it at once.
   */
  changeSound(change: (sound: Sound) => Sound): void;
}

/** A player without a Playback session. */
export function createPlayer({
  createEngine,
  subtitleDecoding,
  translationSourceTypes,
  reporter,
  notices,
}: {
  createEngine: (file: PickedFile) => PlayerEngine;
  subtitleDecoding: SubtitleDecoding;
  translationSourceTypes: readonly TranslationSourceType[];
  reporter: Reporter;
  notices: Notices;
}): PlayerController {
  const playbackSession = createValue<PlaybackSession | null>(null);
  const openFailure = createValue<OpenFailure | null>(null);
  const sound = createValue(DEFAULT_SOUND);
  /** The open Playback session. */
  let current: PlaybackSessionController | null = null;
  /** Cancels the opening begun last; does nothing once that one has ended. */
  let opening: AbortController | null = null;

  return {
    player: { playbackSession, openFailure, sound },
    current: () => current,
    changeSound(change) {
      sound.set(change(sound.get()));
    },
    async open(files) {
      // The user closed the dialog.
      if (files.length === 0) return;
      // Every pick gives up a video still loading, also one that opens nothing:
      // that video would take away the Notice about this pick unread (ERR-6).
      opening?.abort(new Superseded());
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
      const adopt = (engine: PlayerEngine) => {
        const previous = current;
        const next = createPlaybackSession({
          file: video,
          engine,
          createEngine,
          // The session starts with what the sound is now, which may have
          // changed while the video loaded.
          sound,
          subtitleDecoding,
          translationSourceTypes,
          reporter,
          notices,
        });
        current = next;
        playbackSession.set(next.session);
        // Its tracks take away the Notices about them. The new SRT file is not
        // read yet, so the Notices about it are still to come.
        previous?.close();
        // A video is open now, so what kept one from opening is gone (ERR-6).
        openFailure.set(null);
        notices.closeAll("open.no-single-video");
        notices.closeAll("open.video-cannot-open");
        return next;
      };
      /** The session of this pick; null when its video does not open. */
      let opened: PlaybackSessionController | null = null;
      try {
        opened = await openWithNewEngine(
          { createEngine, file: video, signal },
          adopt,
        );
      } catch (cause) {
        if (signal.aborted) return;
        if (!(cause instanceof VideoOpenError)) throw cause;
        const failure: OpenFailure = {
          code: "open.video-cannot-open",
          params: { file: video.name, reason: cause.reason },
        };
        reporter.report(failure, cause);
        // The video area is empty, so it says why (ERR-4).
        if (!current) openFailure.set(failure);
      }
      // Only for a video that has opened (OPEN-7); it is playable by now. Out of
      // the `try`, so that a bug here is not taken for a cancelled opening.
      if (subtitles) await opened?.trackPlaces[1].load(subtitles);
    },
  };
}
