// The one Playback session and the policy of opening a video (OPEN-1 to OPEN-7).
import type { Report } from "./codes.ts";
import type { PickedFile } from "./file-access.ts";
import type { Notices } from "./notices.ts";
import { createValue, read, type Observable } from "./observable.ts";
import {
  VideoOpenError,
  type EngineContainer,
  type Playback,
  type PlayerEngine,
} from "./player-engine.ts";
import type { Reporter } from "./reporter.ts";
import { isVideoFile } from "./video-files.ts";

/**
 * The Playback session as the UI sees it. What changes playback is missing here:
 * that goes through the commands (ARCH-7).
 */
export interface PlaybackSession {
  readonly fileName: string;
  readonly playback: Observable<Playback>;
  /** Shows the picture in `container`, or moves it there (ARCH-10). */
  showIn(container: EngineContainer): void;
}

/** Why the last video did not open. */
export type OpenFailure = Extract<Report, { code: "open.video-cannot-open" }>;

/** What the UI can follow about playing videos. */
export interface Player {
  /** null while no video is open. */
  readonly playbackSession: Observable<PlaybackSession | null>;
  /** What the empty video area shows (ERR-4): null once a video has opened. */
  readonly openFailure: Observable<OpenFailure | null>;
}

/** The player together with what only the commands may do. */
export interface PlayerController {
  readonly player: Player;
  /** Opens the video among the files of one pick. */
  open(files: readonly PickedFile[]): Promise<void>;
  /**
   * Plays a paused video and pauses a playing one, if one is open. When it plays,
   * it gives the engine's promise, so that the command waits and a refusal fails
   * it; a pause is done at once.
   */
  toggle(): void | Promise<void>;
  /** Moves the open video, if there is one, to the nearest time it has. */
  seekTo(ms: number): void;
}

/** Why an opening is cancelled: other files were picked meanwhile (ARCH-23). */
class Superseded extends Error {}

/** A player without a Playback session. */
export function createPlayer({
  createEngine,
  reporter,
  notices,
}: {
  createEngine: (file: PickedFile) => PlayerEngine;
  reporter: Reporter;
  notices: Notices;
}): PlayerController {
  const playbackSession = createValue<PlaybackSession | null>(null);
  const openFailure = createValue<OpenFailure | null>(null);
  /** The engine of the open Playback session. */
  let current: PlayerEngine | null = null;
  /** Cancels the opening begun last; does nothing once that one has ended. */
  let opening: AbortController | null = null;

  return {
    player: { playbackSession, openFailure },
    toggle() {
      if (!current) return;
      if (read(current.playback).paused) return current.play();
      current.pause();
    },
    seekTo(ms) {
      if (!current) return;
      const { durationMs } = read(current.playback);
      current.seekTo(Math.max(0, Math.min(ms, durationMs ?? Infinity)));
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
      const names = files
        .filter((file) => file !== video)
        .map(({ name }) => name);
      if (names.length > 0) {
        reporter.report({ code: "open.files-ignored", params: { names } });
      }
      opening = new AbortController();
      const { signal } = opening;
      const engine = createEngine(video);
      try {
        await engine.open(video, signal);
        // It may have fired after the engine was done but before this line.
        signal.throwIfAborted();
      } catch (cause) {
        engine.close();
        if (signal.aborted) return;
        if (!(cause instanceof VideoOpenError)) throw cause;
        const failure: OpenFailure = {
          code: "open.video-cannot-open",
          params: { file: video.name, reason: cause.reason },
        };
        reporter.report(failure, cause);
        // The video area is empty, so it says why (ERR-4).
        if (!current) openFailure.set(failure);
        return;
      }
      const previous = current;
      current = engine;
      playbackSession.set({
        fileName: video.name,
        playback: engine.playback,
        showIn: (container) => engine.showIn(container),
      });
      previous?.close();
      // A video is open now, so what kept one from opening is gone (ERR-6).
      openFailure.set(null);
      notices.closeAll("open.no-single-video");
      notices.closeAll("open.video-cannot-open");
    },
  };
}
