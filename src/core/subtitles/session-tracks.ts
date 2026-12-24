// The Subtitle tracks of one Playback session, and how a file becomes one.
import type { PickedFile } from "../file-access.ts";
import { createValue, type Observable } from "../observable.ts";
import { Superseded } from "../open-engine.ts";
import type { Playback } from "../player-engine.ts";
import type { Reporter } from "../reporter.ts";
import type { TextDecoding } from "../text-decoding.ts";
import { loadSubtitles, type LoadedSubtitles } from "./load.ts";
import {
  createSubtitleTrack,
  type SubtitleTrack,
  type SubtitleTrackController,
} from "./subtitle-track.ts";

/** The tracks as their Playback session sees them. */
export interface SessionTracks {
  /** null until a file is loaded as Track 1. */
  readonly track1: Observable<SubtitleTrack | null>;
  /**
   * Makes `file` Track 1, or reports why it cannot be one (SUB-12). It rejects
   * only for a bug.
   */
  loadTrack1(file: PickedFile): Promise<void>;
  /**
   * Closes the loaded tracks. A load still going on then gives no track and
   * reports nothing.
   */
  close(): void;
}

/** The tracks of a session whose video reports `playback`; none is loaded. */
export function createSessionTracks({
  playback,
  textDecoding,
  reporter,
}: {
  playback: Observable<Playback>;
  textDecoding: TextDecoding;
  reporter: Reporter;
}): SessionTracks {
  const track1 = createValue<SubtitleTrack | null>(null);
  /** Track 1 with what it was made of, which the UI does not see (SUB-6). */
  let loaded1: {
    readonly source: LoadedSubtitles;
    readonly controller: SubtitleTrackController;
  } | null = null;
  /** Cancels the loads. */
  const closing = new AbortController();
  return {
    track1,
    async loadTrack1(file) {
      const source = await loadSubtitles(file, {
        textDecoding,
        reporter,
        signal: closing.signal,
      });
      if (!source) return;
      const controller = createSubtitleTrack({
        fileName: file.name,
        cues: source.cues,
        playback,
      });
      loaded1 = { source, controller };
      track1.set(controller.track);
    },
    close() {
      closing.abort(new Superseded());
      loaded1?.controller.close();
    },
  };
}
